import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  authAccounts,
  authSessions,
  authUsers,
  deletedAccounts,
} from "../db/schema.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import type { AccountStatus } from "../domain/account.ts";
import {
  countAccountsByStatus,
  deleteStaleIncompleteAccounts,
  INCOMPLETE_ACCOUNT_TTL_MS,
} from "./account-housekeeping.ts";

// B3-15 8번: 신청서 전 계정을 24시간 뒤 지우고, 상태별 계정 수를 센다.

const NOW = new Date("2026-12-02T03:00:00Z");
const MINUTE = 60 * 1000;
let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

beforeEach(async () => {
  await test.db.delete(authUsers);
  await test.db.delete(deletedAccounts);
});

/** 상태와 만든 시각을 정해 사용자 한 명과 세션·로그인 수단을 넣는다. */
async function addUser(
  id: string,
  status: AccountStatus,
  ageMs: number,
): Promise<void> {
  const createdAt = new Date(NOW.getTime() - ageMs);
  const applied =
    status === "incomplete"
      ? {}
      : {
          appliedAt: createdAt,
          age14ConfirmedAt: createdAt,
          termsAgreedVersion: "v",
          termsAgreedAt: createdAt,
        };
  await test.db.insert(authUsers).values({
    id,
    name: id,
    email: `${id}@example.com`,
    status,
    createdAt,
    updatedAt: createdAt,
    ...applied,
  });
  await test.db.insert(authSessions).values({
    id: `s-${id}`,
    token: `t-${id}`,
    userId: id,
    expiresAt: new Date(NOW.getTime() + 1000 * MINUTE),
    createdAt,
    updatedAt: createdAt,
  });
  await test.db.insert(authAccounts).values({
    id: `a-${id}`,
    accountId: `apple-${id}`,
    providerId: "apple",
    userId: id,
    createdAt,
    updatedAt: createdAt,
  });
}

async function ids(): Promise<string[]> {
  return (await test.db.select({ id: authUsers.id }).from(authUsers))
    .map((row) => row.id)
    .sort();
}

describe("deleteStaleIncompleteAccounts", () => {
  it("24시간 경계: 23시간 59분은 남고, 24시간이 지나면 지워진다", async () => {
    await addUser("young", "incomplete", INCOMPLETE_ACCOUNT_TTL_MS - MINUTE);
    await addUser("exact", "incomplete", INCOMPLETE_ACCOUNT_TTL_MS);
    await addUser("old", "incomplete", INCOMPLETE_ACCOUNT_TTL_MS + 1000);
    expect(await deleteStaleIncompleteAccounts(test.db, NOW)).toBe(1);
    expect(await ids()).toEqual(["exact", "young"]);
  });

  it("신청자와 승인된 사용자는 얼마가 지났든 지우지 않는다", async () => {
    await addUser("pending", "pending", 30 * INCOMPLETE_ACCOUNT_TTL_MS);
    await addUser("approved", "approved", 30 * INCOMPLETE_ACCOUNT_TTL_MS);
    expect(await deleteStaleIncompleteAccounts(test.db, NOW)).toBe(0);
    expect(await ids()).toEqual(["approved", "pending"]);
  });

  it("지운 계정의 세션과 로그인 수단도 함께 지워진다. 다른 계정의 것은 남는다", async () => {
    await addUser("old", "incomplete", 2 * INCOMPLETE_ACCOUNT_TTL_MS);
    await addUser("keep", "pending", 2 * INCOMPLETE_ACCOUNT_TTL_MS);
    await deleteStaleIncompleteAccounts(test.db, NOW);
    for (const table of [authSessions, authAccounts]) {
      const rows = await test.db.select({ userId: table.userId }).from(table);
      expect(rows.map((row) => row.userId)).toEqual(["keep"]);
    }
  });

  it("Apple 토큰을 취소하고(3번과 같음) 지운 번호를 남긴다. 기록에 계정 번호가 없다", async () => {
    await addUser("old", "incomplete", INCOMPLETE_ACCOUNT_TTL_MS + 1000);
    await test.db
      .update(authAccounts)
      .set({ refreshToken: "apple-refresh" })
      .where(eq(authAccounts.userId, "old"));
    const calls: string[] = [];
    const logs: string[] = [];
    expect(
      await deleteStaleIncompleteAccounts(test.db, NOW, {
        revocation: {
          fetch: async (input) => {
            calls.push(String(input));
            return new Response(null, { status: 200 });
          },
          apple: null,
          now: () => NOW,
          log: (message) => logs.push(message),
        },
      }),
    ).toBe(1);
    // 서버에 Apple 키가 없는 환경: 부르지 않고 건너뜀을 기록한다
    expect(calls).toEqual([]);
    expect(logs).toEqual([
      "[계정 삭제] Apple 토큰 취소: 건너뜀 — 서버에 Apple 키 없음",
    ]);
    expect(logs.join("")).not.toContain("old");
    expect(
      (await test.db.select().from(deletedAccounts)).map((row) => row.userId),
    ).toEqual(["old"]);
  });

  it("지울 계정이 없어도 실패하지 않고 0이다", async () => {
    expect(await deleteStaleIncompleteAccounts(test.db, NOW)).toBe(0);
  });

  it("24시간 안에 신청을 마치면 신청자가 되어 지워지지 않는다", async () => {
    await addUser("late", "incomplete", 2 * INCOMPLETE_ACCOUNT_TTL_MS);
    await test.db
      .update(authUsers)
      .set({
        status: "pending",
        appliedAt: NOW,
        age14ConfirmedAt: NOW,
        termsAgreedVersion: "v",
        termsAgreedAt: NOW,
      })
      .where(eq(authUsers.id, "late"));
    expect(await deleteStaleIncompleteAccounts(test.db, NOW)).toBe(0);
  });
});

describe("countAccountsByStatus", () => {
  it("상태별 개수이고 없는 상태는 0이다", async () => {
    expect(await countAccountsByStatus(test.db)).toEqual({
      incomplete: 0,
      pending: 0,
      approved: 0,
    });
    await addUser("a", "pending", 0);
    await addUser("b", "pending", 0);
    await addUser("c", "incomplete", 0);
    expect(await countAccountsByStatus(test.db)).toEqual({
      incomplete: 1,
      pending: 2,
      approved: 0,
    });
  });
});
