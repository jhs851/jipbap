import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import { TERMS_VERSION } from "../domain/account.ts";
import {
  type Auth,
  createAuth,
  SIGN_IN_LIMIT,
  SIGN_UP_LIMIT,
} from "./auth-core.ts";
import { nextClientIp } from "./testing/client-ip.ts";

// B3-16 로그인·신청 요청 한도. 실제 Better Auth 인스턴스를 메모리 DB(PGlite)에 붙여 부른다.
// 한도는 같은 IP·같은 주소의 요청 수이고 rate_limit 표에 센다 (data/auth.ts).

const BASE = "http://localhost:3000";
const SECRET = "b3-16-test-secret-0123456789abcdefgh";
let test: TestDatabase;
let auth: Auth;

beforeAll(async () => {
  test = await createTestDatabase();
  auth = createAuth({ db: test.db, secret: SECRET, baseURL: BASE });
  // 가입은 한도를 보지 않는 다른 IP로 해 둔다
  const created = await post("/sign-up/email", nextClientIp(), {
    email: "limit@example.com",
    password: "password-123",
    name: "한도",
    age14: true,
    termsVersion: TERMS_VERSION,
  });
  expect(created.status).toBe(200);
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

beforeEach(async () => {
  await test.db.execute("delete from rate_limit");
});

function post(path: string, ip: string, body: unknown, instance = auth) {
  return instance.handler(
    new Request(`${BASE}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: BASE,
        "x-forwarded-for": ip,
      },
      body: JSON.stringify(body),
    }),
  );
}

function signIn(ip: string, password: string, instance = auth) {
  return post(
    "/sign-in/email",
    ip,
    { email: "limit@example.com", password },
    instance,
  );
}

/** 그 IP의 한도 창을 seconds초 앞으로 돌린다 (시간이 지난 것처럼). */
async function rewind(seconds: number): Promise<void> {
  await test.db.execute(
    `update rate_limit set last_request = last_request - ${seconds * 1000}`,
  );
}

describe("B3-16 1번: 로그인을 많이 틀리면 맞는 비밀번호도 막히고, 시간이 지나면 풀린다", () => {
  it(`${SIGN_IN_LIMIT.max}번째까지는 받고 ${SIGN_IN_LIMIT.max + 1}번째는 맞는 비밀번호여도 429다`, async () => {
    const ip = "203.0.113.10";
    for (let i = 1; i < SIGN_IN_LIMIT.max; i += 1) {
      expect((await signIn(ip, "wrong-password-1")).status, `${i}번째`).toBe(
        401,
      );
    }
    // 한도의 직전: 마지막 허용 시도는 맞는 비밀번호로 들어간다
    expect((await signIn(ip, "password-123")).status).toBe(200);
    // 한도의 직후
    const blocked = await signIn(ip, "password-123");
    expect(blocked.status).toBe(429);
    const retryAfter = Number(blocked.headers.get("x-retry-after"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(SIGN_IN_LIMIT.window);
  });

  it("창이 끝나기 1초 전은 막히고, 창이 지나면 맞는 비밀번호로 들어간다", async () => {
    const ip = "203.0.113.11";
    for (let i = 0; i < SIGN_IN_LIMIT.max; i += 1) {
      await signIn(ip, "wrong-password-1");
    }
    expect((await signIn(ip, "password-123")).status).toBe(429);
    await rewind(SIGN_IN_LIMIT.window - 1);
    expect((await signIn(ip, "password-123")).status).toBe(429);
    await rewind(SIGN_IN_LIMIT.window);
    expect((await signIn(ip, "password-123")).status).toBe(200);
  });

  it("다른 IP는 막히지 않는다", async () => {
    for (let i = 0; i <= SIGN_IN_LIMIT.max; i += 1) {
      await signIn("203.0.113.12", "wrong-password-1");
    }
    expect((await signIn("203.0.113.13", "password-123")).status).toBe(200);
  });
});

describe("B3-16 2번: 신청을 많이 하면 그다음 신청은 계정이 만들어지지 않는다", () => {
  it(`같은 IP에서 ${SIGN_UP_LIMIT.max}번까지 받고 그다음은 429, 계정 없음`, async () => {
    const ip = "203.0.113.20";
    const apply = (n: number) =>
      post("/sign-up/email", ip, {
        email: `spam-${n}@example.com`,
        password: "password-123",
        name: "신청",
        age14: true,
        termsVersion: TERMS_VERSION,
      });
    for (let n = 1; n <= SIGN_UP_LIMIT.max; n += 1) {
      expect((await apply(n)).status, `${n}번째`).toBe(200);
    }
    const over = await apply(SIGN_UP_LIMIT.max + 1);
    expect(over.status).toBe(429);
    const rows = await test.db.execute(
      `select count(*)::int as count from "user" where email = 'spam-${SIGN_UP_LIMIT.max + 1}@example.com'`,
    );
    expect((rows.rows[0] as { count: number }).count).toBe(0);
  });
});

describe("B3-16 3번: 막힌 동안에도 이미 로그인한 다른 기기의 세션은 된다", () => {
  it("같은 IP의 다른 기기도 세션 보기·로그아웃은 막히지 않는다", async () => {
    const ip = "203.0.113.30";
    const ok = await signIn(nextClientIp(), "password-123");
    const cookie =
      ok.headers
        .getSetCookie()
        .find((c) => c.includes("session_token"))
        ?.split(";")[0] ?? "";
    for (let i = 0; i <= SIGN_IN_LIMIT.max; i += 1) {
      await signIn(ip, "wrong-password-1");
    }
    expect((await signIn(ip, "password-123")).status).toBe(429);
    const session = await auth.handler(
      new Request(`${BASE}/api/auth/get-session`, {
        headers: { cookie, "x-forwarded-for": ip },
      }),
    );
    expect(session.status).toBe(200);
    expect((await session.json()).user.email).toBe("limit@example.com");
  });
});

describe("B3-16 4번: 여러 함수(서버 인스턴스)에 걸쳐 함께 센다", () => {
  it("인스턴스 둘이 같은 DB를 보면 합쳐서 한도에 걸린다 (메모리가 아니라 rate_limit 표)", async () => {
    const other = createAuth({ db: test.db, secret: SECRET, baseURL: BASE });
    const ip = "203.0.113.40";
    for (let i = 0; i < SIGN_IN_LIMIT.max; i += 1) {
      const instance = i % 2 === 0 ? auth : other;
      await signIn(ip, "wrong-password-1", instance);
    }
    expect((await signIn(ip, "password-123", other)).status).toBe(429);
    expect((await signIn(ip, "password-123", auth)).status).toBe(429);
    const rows = await test.db.execute(
      "select key, count from rate_limit where key like '203.0.113.40%'",
    );
    expect(rows.rows).toEqual([
      { key: "203.0.113.40|/sign-in/email", count: SIGN_IN_LIMIT.max },
    ]);
  });
});
