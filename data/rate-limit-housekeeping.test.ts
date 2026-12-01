import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { authRateLimits } from "../db/schema.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import {
  deleteStaleRateLimits,
  RATE_LIMIT_RETENTION_MS,
} from "./rate-limit-housekeeping.ts";

// 로그인·신청 시도 기록 정리: 마지막 시도로부터 24시간이 지난 줄만 지운다 (처리방침 "최대 이틀", 2026-12-01 결정).

const NOW = new Date("2026-12-02T03:00:00Z");
let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

beforeEach(async () => {
  await test.db.delete(authRateLimits);
});

async function insert(key: string, ageMs: number) {
  await test.db.insert(authRateLimits).values({
    id: key,
    key,
    count: 3,
    lastRequest: NOW.getTime() - ageMs,
  });
}

async function keys(): Promise<string[]> {
  const rows = await test.db
    .select({ key: authRateLimits.key })
    .from(authRateLimits);
  return rows.map((row) => row.key).sort();
}

describe("rate_limit 정리", () => {
  it("24시간보다 오래된 줄만 지우고, 딱 24시간과 그보다 새 줄은 남긴다 (경계)", async () => {
    await insert("a-just-under", RATE_LIMIT_RETENTION_MS - 1);
    await insert("b-exactly", RATE_LIMIT_RETENTION_MS);
    await insert("c-just-over", RATE_LIMIT_RETENTION_MS + 1);
    await insert("d-week", 7 * RATE_LIMIT_RETENTION_MS);
    await insert("e-fresh", 0);

    expect(await deleteStaleRateLimits(test.db, NOW)).toBe(2);
    expect(await keys()).toEqual(["a-just-under", "b-exactly", "e-fresh"]);
  });

  it("지울 것이 없으면 0이고 아무것도 바뀌지 않는다", async () => {
    await insert("fresh", 60_000);
    expect(await deleteStaleRateLimits(test.db, NOW)).toBe(0);
    expect(await keys()).toEqual(["fresh"]);
  });

  it("보관 시간은 24시간이다 (가장 긴 한도 창 1시간보다 길어 판정이 달라지지 않는다)", async () => {
    const { SIGN_IN_LIMIT, SIGN_UP_LIMIT } = await import("./auth-core.ts");
    expect(RATE_LIMIT_RETENTION_MS).toBe(24 * 60 * 60 * 1000);
    expect(RATE_LIMIT_RETENTION_MS).toBeGreaterThan(
      Math.max(SIGN_IN_LIMIT.window, SIGN_UP_LIMIT.window) * 1000,
    );
  });
});
