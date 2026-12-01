import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { authAccounts, authUsers } from "../db/schema.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import { TERMS_VERSION, type UserId } from "../domain/account.ts";
import { type Auth, createAuth, IOS_BUNDLE_ID } from "./auth-core.ts";
import { submitApplication } from "./me.ts";
import { nextClientIp } from "./testing/client-ip.ts";
import {
  APPLE_ISSUER,
  createFakeIdTokenIssuer,
  GOOGLE_ISSUER,
} from "./testing/fake-id-token.ts";

// B3-04 Apple로 로그인, B3-05 Google로 로그인 (서버). 앱이 OS 로그인 창에서 받은 ID 토큰을 보내는 길
// (POST /api/auth/sign-in/social { provider, idToken: { token } }, docs/api-v3.md 3.1).
// 실제 Apple·Google 대신 테스트 키로 서명한 토큰을 쓰고, 공개 키 주소만 가짜로 답한다 (data/testing/fake-id-token.ts).
// 실제 키로 확인하는 것은 SB3-01 1·2번 뒤 개발 서버에서 한다.

const BASE = "http://localhost:3000";
const SECRET = "b3-04-test-secret-0123456789abcdefgh";
const GOOGLE_CLIENT_ID = "test-google-client.apps.googleusercontent.com";

let test: TestDatabase;
let auth: Auth;
const issuer = createFakeIdTokenIssuer();

beforeAll(async () => {
  test = await createTestDatabase();
  auth = createAuth({
    db: test.db,
    secret: SECRET,
    baseURL: BASE,
    social: {
      apple: { clientId: "test.services.id", clientSecret: "test-secret" },
      google: { clientIds: [GOOGLE_CLIENT_ID], clientSecret: "test-secret" },
    },
  });
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

type Provider = "apple" | "google";

function claimsFor(provider: Provider, sub: string, email?: string) {
  return provider === "apple"
    ? {
        iss: APPLE_ISSUER,
        aud: IOS_BUNDLE_ID,
        sub,
        email,
        email_verified: "true",
      }
    : {
        iss: GOOGLE_ISSUER,
        aud: GOOGLE_CLIENT_ID,
        sub,
        email,
        email_verified: true,
        name: "구글 이름",
      };
}

function post(path: string, body: unknown, instance: Auth = auth) {
  return instance.handler(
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

async function socialSignIn(
  provider: Provider,
  token: string,
  instance: Auth = auth,
) {
  vi.stubGlobal("fetch", issuer.fetchStub);
  return post("/sign-in/social", { provider, idToken: { token } }, instance);
}

async function usersByEmail(email: string) {
  return test.db.select().from(authUsers).where(eq(authUsers.email, email));
}

async function userCount(): Promise<number> {
  return (await test.db.select({ id: authUsers.id }).from(authUsers)).length;
}

async function accountsOf(userId: string) {
  return test.db
    .select()
    .from(authAccounts)
    .where(eq(authAccounts.userId, userId));
}

describe.each(["apple", "google"] as const)(
  "B3-04·05 %s로 로그인",
  (provider) => {
    it("1번: 처음 로그인하면 신청서 전 계정과 세션이 생기고, 신청서를 내야 신청자가 된다", async () => {
      const email = `${provider}-first@example.com`;
      const response = await socialSignIn(
        provider,
        issuer.token(claimsFor(provider, `${provider}-sub-1`, email)),
      );
      expect(response.status).toBe(200);
      expect(
        response.headers
          .getSetCookie()
          .some((c) => c.includes("session_token")),
      ).toBe(true);
      const [user] = await usersByEmail(email);
      expect(user?.status).toBe("incomplete");
      expect(user?.appliedAt).toBeNull();

      const userId = user?.id as UserId;
      expect(
        (
          await submitApplication(
            userId,
            { name: "", age14: true, termsVersion: TERMS_VERSION },
            test.db,
          )
        ).ok,
      ).toBe(false);
      expect(
        await submitApplication(
          userId,
          { name: "신청 이름", age14: true, termsVersion: TERMS_VERSION },
          test.db,
        ),
      ).toEqual({ ok: true, status: "pending" });
      const [applied] = await usersByEmail(email);
      expect(applied?.status).toBe("pending");
      expect(applied?.name).toBe("신청 이름");
    });

    it("2·4번: 같은 계정으로 다시 로그인하면 새 계정 없이 같은 계정이고 상태가 그대로다. 두 번째에 이메일이 없어도 된다", async () => {
      const email = `${provider}-again@example.com`;
      const sub = `${provider}-sub-2`;
      await socialSignIn(
        provider,
        issuer.token(claimsFor(provider, sub, email)),
      );
      const [first] = await usersByEmail(email);
      await test.db
        .update(authUsers)
        .set({
          status: "approved",
          appliedAt: new Date(),
          age14ConfirmedAt: new Date(),
          termsAgreedVersion: TERMS_VERSION,
          termsAgreedAt: new Date(),
        })
        .where(eq(authUsers.email, email));
      const before = await userCount();

      // Apple은 두 번째 로그인에 이메일을 주지 않을 수 있다 (B3-04 4번). Google은 늘 준다.
      const again = await socialSignIn(
        provider,
        issuer.token(
          claimsFor(provider, sub, provider === "apple" ? undefined : email),
        ),
      );
      expect(again.status).toBe(200);
      expect(await userCount()).toBe(before);
      const body = await again.json();
      expect(body.user.id).toBe(first?.id);
      const [after] = await usersByEmail(email);
      expect(after?.status).toBe("approved");
    });

    it("5번: 위조된 토큰, 만료된 토큰, 받는 쪽(aud)이 다른 토큰은 거절되고 계정이 생기지 않는다", async () => {
      const before = await userCount();
      const claims = claimsFor(
        provider,
        `${provider}-sub-bad`,
        `${provider}-bad@example.com`,
      );
      for (const token of [
        issuer.forgedToken(claims),
        issuer.expiredToken(claims),
        issuer.token({ ...claims, aud: "someone-else" }),
        issuer.token({ ...claims, iss: "https://evil.example.com" }),
        "not-a-jwt",
      ]) {
        const response = await socialSignIn(provider, token);
        expect(response.status, token.slice(0, 20)).toBe(401);
        expect((await response.json()).code).toBe("INVALID_TOKEN");
      }
      expect(await userCount()).toBe(before);
    });
  },
);

describe("B3-04 3번: Apple 이메일 숨기기", () => {
  it("중계 주소로 신청되고, 신청서의 이름으로 알아볼 수 있다", async () => {
    const relay = "abc123xyz@privaterelay.appleid.com";
    const response = await socialSignIn(
      "apple",
      issuer.token(claimsFor("apple", "apple-hidden", relay)),
    );
    expect(response.status).toBe(200);
    const [user] = await usersByEmail(relay);
    await submitApplication(
      user?.id as UserId,
      { name: "숨김 사용자", age14: true, termsVersion: TERMS_VERSION },
      test.db,
    );
    const [applied] = await usersByEmail(relay);
    expect(applied?.name).toBe("숨김 사용자");
    expect(applied?.status).toBe("pending");
    expect((await accountsOf(user?.id ?? "")).map((a) => a.providerId)).toEqual(
      ["apple"],
    );
  });
});

describe("B3-04·05 6번: 서버에 키 설정이 없는 수단만 실패한다", () => {
  it("Apple 설정이 없으면 Apple은 503 PROVIDER_UNAVAILABLE이고 이메일·Google은 된다", async () => {
    const noApple = createAuth({
      db: test.db,
      secret: SECRET,
      baseURL: BASE,
      social: { google: { clientIds: [GOOGLE_CLIENT_ID] } },
    });
    const apple = await socialSignIn(
      "apple",
      issuer.token(claimsFor("apple", "apple-none", "apple-none@example.com")),
      noApple,
    );
    expect(apple.status).toBe(503);
    expect((await apple.json()).code).toBe("PROVIDER_UNAVAILABLE");
    expect(await usersByEmail("apple-none@example.com")).toEqual([]);

    const google = await socialSignIn(
      "google",
      issuer.token(claimsFor("google", "google-ok", "google-ok@example.com")),
      noApple,
    );
    expect(google.status).toBe(200);

    const email = await post(
      "/sign-up/email",
      {
        email: "email-ok@example.com",
        password: "password-123",
        name: "이메일",
        age14: true,
        termsVersion: TERMS_VERSION,
      },
      noApple,
    );
    expect(email.status).toBe(200);
  });

  it("Google 설정이 없으면 Google만 503이다", async () => {
    const noGoogle = createAuth({
      db: test.db,
      secret: SECRET,
      baseURL: BASE,
      social: { apple: { clientId: "test.services.id" } },
    });
    const google = await socialSignIn(
      "google",
      issuer.token(claimsFor("google", "g-none", "g-none@example.com")),
      noGoogle,
    );
    expect(google.status).toBe(503);
    const apple = await socialSignIn(
      "apple",
      issuer.token(claimsFor("apple", "a-ok", "a-ok@example.com")),
      noGoogle,
    );
    expect(apple.status).toBe(200);
  });
});

describe("B3-05 2번: Google 로그인 범위는 openid·email·profile뿐이다", () => {
  it("웹 로그인 주소의 scope", async () => {
    const response = await post("/sign-in/social", {
      provider: "google",
      callbackURL: "/",
    });
    expect(response.status).toBe(200);
    const { url } = await response.json();
    const scopes = (new URL(url).searchParams.get("scope") ?? "")
      .split(" ")
      .sort();
    expect(scopes).toEqual(["email", "openid", "profile"]);
  });
});

describe("B3-05 3번: 같은 이메일의 이메일 계정이 있을 때 (설계 3장)", () => {
  async function emailSignUp(email: string, password: string) {
    const response = await post("/sign-up/email", {
      email,
      password,
      name: "먼저 신청",
      age14: true,
      termsVersion: TERMS_VERSION,
    });
    expect(response.status).toBe(200);
  }

  function emailSignIn(email: string, password: string) {
    return post("/sign-in/email", { email, password });
  }

  it.each(["google", "apple"] as const)(
    "%s가 이메일을 확인해 주면 그 계정에 이어지고, 그 계정의 비밀번호는 무효화된다 (남이 먼저 신청해 둔 비밀번호로 들어갈 수 없다)",
    async (provider) => {
      const email = `victim-${provider}@example.com`;
      await emailSignUp(email, "attacker-password-1");
      const [before] = await usersByEmail(email);
      const count = await userCount();

      const response = await socialSignIn(
        provider,
        issuer.token(claimsFor(provider, `${provider}-victim`, email)),
      );
      expect(response.status).toBe(200);
      expect((await response.json()).user.id).toBe(before?.id);
      expect(await userCount()).toBe(count);

      const accounts = await accountsOf(before?.id ?? "");
      expect(accounts.map((a) => a.providerId).sort()).toEqual(
        ["credential", provider].sort(),
      );
      expect(
        accounts.find((a) => a.providerId === "credential")?.password,
      ).toBeNull();

      // 먼저 신청해 둔 사람의 비밀번호로는 이제 들어갈 수 없다
      const attacker = await emailSignIn(email, "attacker-password-1");
      expect(attacker.status).toBe(401);
      expect((await attacker.json()).code).toBe("INVALID_EMAIL_OR_PASSWORD");
      // 상태는 그대로 (이메일 신청자 = 승인 대기)
      expect((await usersByEmail(email))[0]?.status).toBe("pending");
    },
  );

  it("Google이 이메일을 '확인 안 됨'으로 주면 잇지 않고 새 계정도 만들지 않는다", async () => {
    const email = "unverified@example.com";
    await emailSignUp(email, "owner-password-1");
    const count = await userCount();
    const response = await socialSignIn(
      "google",
      issuer.token({
        ...claimsFor("google", "google-unverified", email),
        email_verified: false,
      }),
    );
    // 라이브러리 값: 401 OAUTH_LINK_ERROR ("account not linked"). 앱은 email_in_use_other_method로 본다 (api-v3 2장)
    expect(response.status).toBe(401);
    expect((await response.json()).code).toBe("OAUTH_LINK_ERROR");
    expect(await userCount()).toBe(count);
    const [user] = await usersByEmail(email);
    expect((await accountsOf(user?.id ?? "")).map((a) => a.providerId)).toEqual(
      ["credential"],
    );
    // 원래 비밀번호는 그대로 쓸 수 있다
    expect((await emailSignIn(email, "owner-password-1")).status).toBe(200);
  });
});

describe("앱의 번들 ID", () => {
  it("IOS_BUNDLE_ID가 mobile/app.json의 ios.bundleIdentifier와 같다", () => {
    const appJson = JSON.parse(
      readFileSync(new URL("../mobile/app.json", import.meta.url), "utf8"),
    );
    expect(appJson.expo.ios.bundleIdentifier).toBe(IOS_BUNDLE_ID);
  });
});
