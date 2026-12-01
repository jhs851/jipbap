import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import { TERMS_VERSION } from "../domain/account.ts";
import { withOrigin } from "./auth-app-origin.ts";
import { APP_ORIGIN, type Auth, createAuth } from "./auth-core.ts";
import { nextClientIp } from "./testing/client-ip.ts";

// 앱(Expo)의 쿠키 실린 POST가 Better Auth의 출처 검사를 지나는지 (fe가 찾은 빈틈, 2026-12-01).
// 앱은 브라우저가 아니라 Origin 머리글이 없고, @better-auth/expo 클라이언트가 대신 `expo-origin: jipbap://`를 싣는다.
// 서버가 이 머리글을 Origin으로 옮기고 jipbap://를 믿을 출처로 두지 않으면, 로그아웃·비밀번호 바꾸기 같은
// 쿠키 실린 POST가 403 MISSING_OR_NULL_ORIGIN이 된다.
// Better Auth는 테스트 환경에서 출처 검사를 기본으로 끄므로, createAuth가 운영과 같이 켜 둔 것도 함께 확인한다.

const BASE = "http://localhost:3000";
let test: TestDatabase;
let auth: Auth;

beforeAll(async () => {
  test = await createTestDatabase();
  auth = createAuth({
    db: test.db,
    secret: "expo-origin-test-secret-0123456789abcd",
    baseURL: BASE,
  });
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

function post(path: string, headers: Record<string, string>, body: unknown) {
  return auth.handler(
    new Request(`${BASE}/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": nextClientIp(),
        ...headers,
      },
      body: JSON.stringify(body),
    }),
  );
}

/** 이메일로 신청해 세션 쿠키(`name=value`)를 받는다. 신청은 브라우저처럼 Origin을 싣는다. */
async function signUp(email: string): Promise<string> {
  const response = await post(
    "/sign-up/email",
    { origin: BASE },
    {
      email,
      password: "password-123",
      name: "앱",
      age14: true,
      termsVersion: TERMS_VERSION,
    },
  );
  expect(response.status).toBe(200);
  const raw = response.headers
    .getSetCookie()
    .find((cookie) => cookie.includes("session_token"));
  if (raw === undefined) throw new Error("세션 쿠키가 없다");
  return raw.split(";")[0] ?? "";
}

async function errorCode(response: Response): Promise<string | undefined> {
  const body = (await response.json()) as { code?: string } | null;
  return body?.code;
}

describe("앱의 쿠키 실린 POST: expo-origin 머리글", () => {
  it("앱처럼 세션 쿠키와 expo-origin: jipbap://만 실은 로그아웃이 된다", async () => {
    const cookie = await signUp("expo-sign-out@example.com");
    const response = await post(
      "/sign-out",
      { cookie, "expo-origin": APP_ORIGIN },
      {},
    );
    expect(response.status).toBe(200);
  });

  it("개발용 빌드가 싣는 jipbap://<Metro 주소>도 된다 (expo-linking의 createURL이 hostUri를 붙인다)", async () => {
    const cookie = await signUp("expo-dev@example.com");
    const response = await post(
      "/sign-out",
      { cookie, "expo-origin": "jipbap://192.168.0.10:8081" },
      {},
    );
    expect(response.status).toBe(200);
  });

  it("비밀번호 바꾸기도 된다", async () => {
    const cookie = await signUp("expo-change@example.com");
    const response = await post(
      "/change-password",
      { cookie, "expo-origin": APP_ORIGIN },
      { currentPassword: "password-123", newPassword: "password-456" },
    );
    expect(response.status).toBe(200);
  });
});

describe("출처 검사는 그대로 켜져 있다 (테스트 환경 기본값에 기대지 않는다)", () => {
  it("쿠키만 있고 Origin도 expo-origin도 없으면 403 MISSING_OR_NULL_ORIGIN", async () => {
    const cookie = await signUp("expo-none@example.com");
    const response = await post("/sign-out", { cookie }, {});
    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe("MISSING_OR_NULL_ORIGIN");
  });

  it("expo-origin이 믿을 출처가 아니면 403 INVALID_ORIGIN", async () => {
    const cookie = await signUp("expo-evil@example.com");
    for (const origin of ["https://evil.example", "evil://", "exp://"]) {
      const response = await post(
        "/sign-out",
        { cookie, "expo-origin": origin },
        {},
      );
      expect(response.status, origin).toBe(403);
      expect(await errorCode(response), origin).toBe("INVALID_ORIGIN");
    }
  });

  it("브라우저의 Origin이 있으면 expo-origin으로 덮어쓰지 않는다 (다른 사이트가 머리글을 붙여도 소용없다)", async () => {
    const cookie = await signUp("expo-both@example.com");
    const response = await post(
      "/sign-out",
      { cookie, origin: "https://evil.example", "expo-origin": APP_ORIGIN },
      {},
    );
    expect(response.status).toBe(403);
    expect(await errorCode(response)).toBe("INVALID_ORIGIN");
  });

  it("서버 자신의 주소(Origin)는 그대로 된다", async () => {
    const cookie = await signUp("expo-self@example.com");
    const response = await post("/sign-out", { cookie, origin: BASE }, {});
    expect(response.status).toBe(200);
  });
});

describe("withOrigin: 들어온 요청을 고치지 않고 Origin만 바꾼 새 요청", () => {
  it("주소·방법·본문을 그대로 옮기고 Origin을 단다", async () => {
    const original = new Request(`${BASE}/api/auth/sign-in/email?x=1`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "expo-origin": APP_ORIGIN,
      },
      body: JSON.stringify({ email: "a@example.com" }),
    });
    const changed = withOrigin(original, APP_ORIGIN);
    expect(changed.url).toBe(`${BASE}/api/auth/sign-in/email?x=1`);
    expect(changed.method).toBe("POST");
    expect(changed.headers.get("origin")).toBe(APP_ORIGIN);
    expect(changed.headers.get("content-type")).toBe("application/json");
    expect(await changed.json()).toEqual({ email: "a@example.com" });
    expect(original.headers.get("origin")).toBeNull();
  });

  it("GET은 본문 없이 옮긴다", () => {
    const changed = withOrigin(
      new Request(`${BASE}/api/auth/get-session`),
      APP_ORIGIN,
    );
    expect(changed.method).toBe("GET");
    expect(changed.body).toBeNull();
  });

  it("Request로 알아보지 못하는 요청 모양(Next 서버의 요청 객체처럼)이어도 주소를 잃지 않는다 (f7a6213 버그)", () => {
    const foreign = {
      url: `${BASE}/api/auth/sign-out`,
      method: "POST",
      headers: new Headers({ cookie: "a=b" }),
      body: null,
      signal: new AbortController().signal,
    } as unknown as Request;
    const changed = withOrigin(foreign, APP_ORIGIN);
    expect(changed.url).toBe(`${BASE}/api/auth/sign-out`);
    expect(changed.headers.get("origin")).toBe(APP_ORIGIN);
    expect(changed.headers.get("cookie")).toBe("a=b");
  });
});
