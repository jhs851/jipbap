import { generateKeyPairSync } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { authAccounts, authUsers } from "../db/schema.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import type { UserId } from "../domain/account.ts";
import { deleteAccount } from "./account-deletion.ts";
import { saveAppleAuthorization } from "./apple-authorization.ts";
import type { RevocationDeps } from "./social-token-revocation.ts";

// B3-20 Apple 토큰 취소 준비 (docs/ops-setup-social-login.md 6장). 가짜 Apple 응답으로 돈다(네트워크 없음).

const KEY = generateKeyPairSync("ec", { namedCurve: "P-256" })
  .privateKey.export({ format: "pem", type: "pkcs8" })
  .toString();
const APPLE = {
  clientId: "com.jhs851.jipbap",
  teamId: "TEAM123456",
  keyId: "KEY1234567",
  privateKey: KEY,
};
const X = "user-x" as UserId;
const Y = "user-y" as UserId;

let test: TestDatabase;
let calls: { url: string; body: URLSearchParams }[];
let logs: string[];
let tokenResponse: () => Response;

function deps(apple: RevocationDeps["apple"] = APPLE): RevocationDeps {
  return {
    fetch: async (input, init) => {
      calls.push({
        url: String(input),
        body: new URLSearchParams(String(init?.body ?? "")),
      });
      return String(input).endsWith("/auth/token")
        ? tokenResponse()
        : new Response(null, { status: 200 });
    },
    apple,
    now: () => new Date("2026-12-01T00:00:00Z"),
    log: (message) => logs.push(message),
  };
}

async function addUser(id: string, provider: "apple" | "google") {
  await test.db
    .insert(authUsers)
    .values({ id, name: id, email: `${id}@example.com` });
  await test.db.insert(authAccounts).values({
    id: `a-${id}`,
    accountId: `${provider}-sub-${id}`,
    providerId: provider,
    userId: id,
    updatedAt: new Date(),
  });
}

async function refreshTokenOf(id: string) {
  const [row] = await test.db
    .select({ refreshToken: authAccounts.refreshToken })
    .from(authAccounts)
    .where(eq(authAccounts.userId, id));
  return row?.refreshToken ?? null;
}

beforeAll(async () => {
  test = await createTestDatabase();
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

beforeEach(async () => {
  await test.db.delete(authUsers);
  calls = [];
  logs = [];
  tokenResponse = () =>
    Response.json({ refresh_token: "apple-refresh-x", id_token: "…" });
  await addUser(X, "apple");
  await addUser(Y, "apple");
});

describe("코드 → refresh token 저장", () => {
  it("Apple에 번들 ID·client_secret·code로 바꾸고, 그 사람의 apple 줄에만 저장한다", async () => {
    expect(await saveAppleAuthorization(X, "code-1", test.db, deps())).toEqual({
      ok: true,
      stored: true,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("https://appleid.apple.com/auth/token");
    expect(Object.fromEntries(calls[0]?.body ?? [])).toMatchObject({
      client_id: "com.jhs851.jipbap",
      code: "code-1",
      grant_type: "authorization_code",
    });
    expect(calls[0]?.body.get("client_secret")?.split(".")).toHaveLength(3);
    expect(await refreshTokenOf(X)).toBe("apple-refresh-x");
    expect(await refreshTokenOf(Y)).toBeNull();
    expect(logs.join("")).not.toContain("code-1");
  });

  it("계정을 지우면 저장한 refresh token으로 Apple 취소를 부른다", async () => {
    await saveAppleAuthorization(X, "code-1", test.db, deps());
    calls = [];
    await deleteAccount(test.db, X, { revocation: deps() });
    expect(calls.map((call) => call.url)).toEqual([
      "https://appleid.apple.com/auth/revoke",
    ]);
    expect(calls[0]?.body.get("token")).toBe("apple-refresh-x");
    expect(calls[0]?.body.get("token_type_hint")).toBe("refresh_token");
    expect(logs).toContain("[계정 삭제] Apple 토큰 취소: 취소함");
  });

  it("서버에 키가 없으면 Apple을 부르지 않고 기록만 남긴다 (stored: false)", async () => {
    expect(
      await saveAppleAuthorization(X, "code-1", test.db, deps(null)),
    ).toEqual({ ok: true, stored: false });
    expect(calls).toEqual([]);
    expect(logs).toEqual([
      "[Apple 연결] refresh token 받기: 건너뜀 — 서버에 Apple 키 없음",
    ]);
    expect(await refreshTokenOf(X)).toBeNull();
  });

  it.each([
    [
      "Apple이 400 (끝난·쓴 코드)",
      () => Response.json({ error: "invalid_grant" }, { status: 400 }),
    ],
    ["refresh token이 없는 응답", () => Response.json({ id_token: "…" })],
    [
      "네트워크 오류",
      () => {
        throw new Error("offline");
      },
    ],
  ] as const)(
    "%s면 stored: false이고 기록이 남는다",
    async (_label, respond) => {
      tokenResponse = respond as () => Response;
      expect(
        await saveAppleAuthorization(X, "code-1", test.db, deps()),
      ).toEqual({
        ok: true,
        stored: false,
      });
      expect(logs).toEqual([
        "[Apple 연결] refresh token 받기: 실패 — 로그인은 그대로",
      ]);
      expect(await refreshTokenOf(X)).toBeNull();
    },
  );

  it("Apple로 이어지지 않은 계정은 Apple을 부르지 않는다", async () => {
    await addUser("user-g", "google");
    expect(
      await saveAppleAuthorization(
        "user-g" as UserId,
        "code-1",
        test.db,
        deps(),
      ),
    ).toEqual({ ok: true, stored: false });
    expect(calls).toEqual([]);
  });
});
