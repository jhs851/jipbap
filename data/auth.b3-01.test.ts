import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authAccounts, authSessions, authUsers } from "../db/schema.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import { TERMS_VERSION } from "../domain/account.ts";
import {
  type Auth,
  createAuth,
  SESSION_EXPIRES_IN_SECONDS,
} from "./auth-core.ts";
import { nextClientIp } from "./testing/client-ip.ts";

// B3-01 로그인 라이브러리와 이메일 로그인 (서버). 실제 Better Auth 인스턴스를 메모리 DB(PGlite)에 붙여 HTTP 요청으로 부른다.

const BASE = "http://localhost:3000";
let test: TestDatabase;
let auth: Auth;

beforeAll(async () => {
  test = await createTestDatabase();
  auth = createAuth({
    db: test.db,
    secret: "test-secret-0123456789-abcdefghijklmnop",
    baseURL: BASE,
  });
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

function post(path: string, body: unknown, cookie?: string) {
  return auth.handler(
    new Request(`${BASE}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: BASE,
        "x-forwarded-for": nextClientIp(),
        ...(cookie === undefined ? {} : { cookie }),
      },
      body: JSON.stringify(body),
    }),
  );
}

function getSession(cookie: string) {
  return auth.handler(
    new Request(`${BASE}/api/auth/get-session`, { headers: { cookie } }),
  );
}

/** 응답의 세션 쿠키 (`name=value`). */
function sessionCookie(response: Response): string {
  const raw = response.headers
    .getSetCookie()
    .find((c) => c.includes("session_token"));
  if (raw === undefined) throw new Error("세션 쿠키가 없다");
  return raw.split(";")[0] ?? "";
}

async function signUp(
  email: string,
  password = "password-123",
  name = "테스트",
) {
  return post("/sign-up/email", {
    email,
    password,
    name,
    age14: true,
    termsVersion: TERMS_VERSION,
  });
}

async function signIn(email: string, password = "password-123") {
  return post("/sign-in/email", { email, password });
}

describe("B3-01 이메일 가입·로그인", () => {
  it("1번: 가입하면 세션이 생기고, 같은 값으로 로그인해도 세션이 생긴다. 틀린 비밀번호와 없는 이메일은 같은 거절 코드다", async () => {
    const created = await signUp("one@example.com");
    expect(created.status).toBe(200);
    const me = await (await getSession(sessionCookie(created))).json();
    expect(me.user.email).toBe("one@example.com");

    const ok = await signIn("one@example.com");
    expect(ok.status).toBe(200);
    expect(sessionCookie(ok)).not.toBe("");

    const wrong = await signIn("one@example.com", "wrong-password-1");
    const unknown = await signIn("nobody@example.com");
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    const wrongBody = await wrong.json();
    const unknownBody = await unknown.json();
    expect(wrongBody.code).toBe("INVALID_EMAIL_OR_PASSWORD");
    expect(unknownBody.code).toBe(wrongBody.code);
  });

  it("2번: 이미 있는 이메일로 다시 가입하면 새 계정이 생기지 않는다 (응답 코드는 api-v3에 적음)", async () => {
    await signUp("dup@example.com");
    const again = await signUp("dup@example.com", "other-password-9");
    expect(again.status).toBe(422);
    expect((await again.json()).code).toBe(
      "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL",
    );
    const rows = await test.db
      .select()
      .from(authUsers)
      .where(eq(authUsers.email, "dup@example.com"));
    expect(rows).toHaveLength(1);
  });

  it("3번: 앞뒤 공백·대문자가 섞인 이메일은 같은 이메일이다 (`A@x.com `과 `a@x.com`)", async () => {
    const created = await signUp(" Mixed@Example.COM ");
    expect(created.status).toBe(200);
    const [row] = await test.db
      .select({ email: authUsers.email })
      .from(authUsers)
      .where(eq(authUsers.email, "mixed@example.com"));
    expect(row?.email).toBe("mixed@example.com");
    expect((await signIn("mixed@example.com")).status).toBe(200);
    expect((await signIn("  MIXED@example.com")).status).toBe(200);
    expect((await signUp("mixed@example.com ")).status).toBe(422);
  });

  it("4번: 메일 서비스 설정 없이 가입·로그인이 된다 (메일을 보내지 않는다)", async () => {
    // 이 테스트 실행 전체에 메일 서비스 키가 없다. 1·3번이 그 상태에서 성공했다.
    expect(process.env.RESEND_API_KEY).toBeUndefined();
    expect((await signUp("nomail@example.com")).status).toBe(200);
  });

  it("5번: 로그아웃하면 그 기기의 세션만 끝나고 다른 기기 세션은 그대로다. 끝난 세션으로 부르면 세션이 없다", async () => {
    await signUp("two@example.com");
    const deviceA = sessionCookie(await signIn("two@example.com"));
    const deviceB = sessionCookie(await signIn("two@example.com"));

    expect((await post("/sign-out", {}, deviceA)).status).toBe(200);
    expect(await (await getSession(deviceA)).json()).toBeNull();
    expect((await (await getSession(deviceB)).json()).user.email).toBe(
      "two@example.com",
    );
  });

  it("6번: 세션은 90일 뒤에 끝난다. 만료 1초 전은 되고 1초 지나면 세션이 없다", async () => {
    await signUp("ninety@example.com");
    const cookie = sessionCookie(await signIn("ninety@example.com"));
    const token =
      decodeURIComponent(cookie.split("=")[1] ?? "").split(".")[0] ?? "";
    const [session] = await test.db
      .select()
      .from(authSessions)
      .where(eq(authSessions.token, token));
    if (session === undefined) throw new Error("세션 줄이 없다");
    const days = (session.expiresAt.getTime() - Date.now()) / 1000;
    expect(Math.abs(days - SESSION_EXPIRES_IN_SECONDS)).toBeLessThan(60);

    const setExpiry = (ms: number) =>
      test.db
        .update(authSessions)
        .set({ expiresAt: new Date(Date.now() + ms) })
        .where(eq(authSessions.id, session.id));
    await setExpiry(1000 * 5);
    expect(await (await getSession(cookie)).json()).not.toBeNull();
    await setExpiry(-1000);
    expect(await (await getSession(cookie)).json()).toBeNull();
  });

  it("7번: 비밀번호 원문은 DB에 없고 해시만 있다", async () => {
    const password = "plain-text-secret-77";
    await signUp("hash@example.com", password);
    const [user] = await test.db
      .select({ id: authUsers.id })
      .from(authUsers)
      .where(eq(authUsers.email, "hash@example.com"));
    const accounts = await test.db
      .select()
      .from(authAccounts)
      .where(eq(authAccounts.userId, user?.id ?? ""));
    expect(accounts).toHaveLength(1);
    expect(accounts[0]?.providerId).toBe("credential");
    expect(accounts[0]?.password).not.toContain(password);
    expect(accounts[0]?.password?.length).toBeGreaterThan(40);
    const dump = JSON.stringify(
      await test.db.execute('select * from account, "user", session'),
    );
    expect(dump).not.toContain(password);
  });
});
