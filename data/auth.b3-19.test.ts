import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authUsers } from "../db/schema.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import { TERMS_VERSION } from "../domain/account.ts";
import { type Auth, createAuth } from "./auth-core.ts";
import { nextClientIp } from "./testing/client-ip.ts";

// B3-19 3번: 임시 비밀번호 만료 경계. 로그인 전 훅이 "만든 시각 + 24시간 정각부터" 거절하는지 시계를 바꿔 끼워 본다.

const BASE = "http://localhost:3000";
const EXPIRES_AT = new Date("2026-12-02T09:00:00.000Z");
let clock = new Date(EXPIRES_AT);
let test: TestDatabase;
let auth: Auth;

beforeAll(async () => {
  test = await createTestDatabase();
  auth = createAuth({
    db: test.db,
    secret: "test-secret-0123456789-abcdefghijklmnop",
    baseURL: BASE,
    now: () => clock,
  });
  const created = await post("/sign-up/email", {
    email: "temp@example.com",
    password: "password-123",
    name: "테스트",
    age14: true,
    termsVersion: TERMS_VERSION,
  });
  expect(created.status).toBe(200);
  await test.db
    .update(authUsers)
    .set({ mustChangePassword: true, tempPasswordExpiresAt: EXPIRES_AT })
    .where(eq(authUsers.email, "temp@example.com"));
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

function post(path: string, body: unknown) {
  return auth.handler(
    new Request(`${BASE}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: BASE,
        "x-forwarded-for": nextClientIp(),
      },
      body: JSON.stringify(body),
    }),
  );
}

describe("B3-19 3번: 만료 경계", () => {
  it.each([
    ["끝나기 1밀리초 전에는 로그인된다", -1, 200],
    ["끝나는 정각에는 401", 0, 401],
    ["끝난 뒤 1분에는 401", 60_000, 401],
  ] as const)("%s", async (_label, offset, status) => {
    clock = new Date(EXPIRES_AT.getTime() + offset);
    const response = await post("/sign-in/email", {
      email: "temp@example.com",
      password: "password-123",
    });
    expect(response.status).toBe(status);
    if (status === 401) {
      expect((await response.json()).code).toBe("TEMPORARY_PASSWORD_EXPIRED");
    }
  });

  it("임시 비밀번호 상태가 아니면 끝난 시각이 남아 있어도 막지 않는다", async () => {
    await test.db
      .update(authUsers)
      .set({ mustChangePassword: false })
      .where(eq(authUsers.email, "temp@example.com"));
    clock = new Date(EXPIRES_AT.getTime() + 60_000);
    const response = await post("/sign-in/email", {
      email: "temp@example.com",
      password: "password-123",
    });
    expect(response.status).toBe(200);
  });
});
