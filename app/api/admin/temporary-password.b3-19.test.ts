import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearCredentialPassword,
  countUserRows,
  makeAdmin,
  readCredentialHash,
  readUserRow,
  setTemporaryPasswordState,
} from "../../../data/testing/account-rows.ts";
import { nextClientIp } from "../../../data/testing/client-ip.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

// B3-19 심바가 하는 비밀번호 재설정 (docs/v3-auth-design.md 7장, docs/api-v3.md 3.2).
// test.userId를 관리자(심바)로 두고, 이메일로 가입한 승인된 사용자 X의 임시 비밀번호를 만든다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const temporaryPasswordRoute = await import(
  "./users/[userId]/temporary-password/route.ts"
);
const meRoute = await import("../me/route.ts");
const applicationRoute = await import("../me/application/route.ts");
const recipesRoute = await import("../recipes/route.ts");
const applicantsRoute = await import("./applicants/route.ts");
const authRoute = await import("../auth/[...all]/route.ts");

const BASE = "http://localhost:3000";
const test = setUpRouteTestDatabase({ today: "2026-12-02" });

beforeEach(async () => {
  await makeAdmin(test.db, test.userId);
});

function issue(userId: string, headers: Record<string, string> = {}) {
  return temporaryPasswordRoute.POST(
    jsonRequest(
      "POST",
      `/api/admin/users/${userId}/temporary-password`,
      {},
      headers,
    ),
    routeParams({ userId }),
  );
}

function auth(path: string, body: unknown, cookie?: string) {
  return authRoute.POST(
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

function signIn(email: string, password: string) {
  return auth("/sign-in/email", { email, password });
}

function cookieOf(response: Response): string {
  const raw = response.headers
    .getSetCookie()
    .find((each) => each.includes("session_token"));
  if (raw === undefined) throw new Error("세션 쿠키가 없다");
  return raw.split(";")[0] ?? "";
}

function credentialHash(userId: string) {
  return readCredentialHash(test.db, userId);
}

describe("B3-19 1번: 임시 비밀번호가 한 번만 보이고, X의 모든 세션이 끝나고, 원문은 남지 않는다", () => {
  it("발급", async () => {
    const x = await test.signUpApprovedUser("x@example.com");
    // 다른 기기의 세션을 하나 더 만든다
    const otherDevice = cookieOf(await signIn("x@example.com", "password-123"));
    const before = await credentialHash(x.userId);
    const logs = [
      vi.spyOn(console, "log"),
      vi.spyOn(console, "info"),
      vi.spyOn(console, "warn"),
      vi.spyOn(console, "error"),
    ];
    const issuedAt = Date.now();

    const response = await issue(x.userId);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.temporaryPassword).toMatch(/^[^0O1l]{12}$/);

    // 원문은 DB에 없다: 해시가 바뀌었고 원문을 담지 않는다
    const after = await credentialHash(x.userId);
    expect(after).not.toBe(before);
    expect(after).not.toContain(body.temporaryPassword);
    const user = await readUserRow(test.db, x.userId);
    expect(JSON.stringify(user)).not.toContain(body.temporaryPassword);
    expect(user?.mustChangePassword).toBe(true);
    const expiresAt = user?.tempPasswordExpiresAt?.getTime() ?? 0;
    expect(expiresAt - issuedAt).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000);
    expect(expiresAt - Date.now()).toBeLessThanOrEqual(24 * 60 * 60 * 1000);
    // 서버 기록에도 없다
    for (const spy of logs) {
      for (const args of spy.mock.calls) {
        expect(JSON.stringify(args)).not.toContain(body.temporaryPassword);
      }
    }

    // 모든 기기 세션이 끝났다
    expect((await countUserRows(test.db, x.userId)).sessions).toBe(0);
    for (const cookie of [x.cookie, otherDevice]) {
      const me = await meRoute.GET(apiRequest("GET", "/api/me", { cookie }));
      expect(me.status).toBe(401);
    }
    // 옛 비밀번호로는 들어갈 수 없다
    expect((await signIn("x@example.com", "password-123")).status).toBe(401);
    // 다른 사람(심바)의 세션은 그대로다
    expect((await meRoute.GET(apiRequest("GET", "/api/me"))).status).toBe(200);
  });
});

describe("B3-19 2번: 임시 비밀번호로 들어오면 새 비밀번호를 정하기 전에는 다른 API를 쓸 수 없다", () => {
  it("내 상태만 되고 나머지는 403 password_change_required, 바꾸면 평소처럼", async () => {
    const x = await test.signUpApprovedUser("x2@example.com");
    await test.copyRecipesTo(x.userId, " (X)");
    const { temporaryPassword } = await (await issue(x.userId)).json();

    const signedIn = await signIn("x2@example.com", temporaryPassword);
    expect(signedIn.status).toBe(200);
    const cookie = cookieOf(signedIn);
    // 다른 기기도 임시 비밀번호로 들어와 둔다 (바꾼 뒤 끊긴다)
    const otherDevice = cookieOf(
      await signIn("x2@example.com", temporaryPassword),
    );

    const me = await meRoute.GET(apiRequest("GET", "/api/me", { cookie }));
    expect(me.status).toBe(200);
    expect((await me.json()).me.mustChangePassword).toBe(true);

    for (const response of [
      await recipesRoute.GET(apiRequest("GET", "/api/recipes", { cookie })),
      await applicationRoute.POST(
        jsonRequest("POST", "/api/me/application", {}, { cookie }),
      ),
    ]) {
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        ok: false,
        reason: "password_change_required",
      });
    }

    // 지금 비밀번호가 틀리면 바뀌지 않는다
    const wrong = await auth(
      "/change-password",
      { currentPassword: "wrong-password", newPassword: "new-password-1" },
      cookie,
    );
    expect(wrong.status).toBe(400);
    expect((await readUserRow(test.db, x.userId))?.mustChangePassword).toBe(
      true,
    );

    const changed = await auth(
      "/change-password",
      {
        currentPassword: temporaryPassword,
        newPassword: "new-password-1",
        revokeOtherSessions: true,
      },
      cookie,
    );
    expect(changed.status).toBe(200);
    const newCookie = cookieOf(changed);
    const user = await readUserRow(test.db, x.userId);
    expect(user?.mustChangePassword).toBe(false);
    expect(user?.tempPasswordExpiresAt).toBeNull();

    const recipes = await recipesRoute.GET(
      apiRequest("GET", "/api/recipes", { cookie: newCookie }),
    );
    expect(recipes.status).toBe(200);
    // 다른 기기의 임시 세션은 끝났다
    expect(
      (
        await recipesRoute.GET(
          apiRequest("GET", "/api/recipes", { cookie: otherDevice }),
        )
      ).status,
    ).toBe(401);
    // 새 비밀번호로 로그인되고, 임시 비밀번호로는 안 된다
    expect((await signIn("x2@example.com", "new-password-1")).status).toBe(200);
    expect((await signIn("x2@example.com", temporaryPassword)).status).toBe(
      401,
    );
  });

  it("바꾸기 전에는 관리자 주소도 password_change_required다 (심바 자신의 재설정)", async () => {
    await setTemporaryPasswordState(test.db, test.userId, {
      mustChangePassword: true,
    });
    const response = await applicantsRoute.GET(
      apiRequest("GET", "/api/admin/applicants"),
    );
    expect(response.status).toBe(403);
    expect((await response.json()).reason).toBe("password_change_required");
  });
});

describe("B3-19 3번: 하루가 지나면 그 임시 비밀번호로 로그인할 수 없다", () => {
  it.each([
    ["맞는 임시 비밀번호", true],
    ["틀린 비밀번호", false],
  ])("%s도 401 TEMPORARY_PASSWORD_EXPIRED", async (_label, correct) => {
    const x = await test.signUpApprovedUser("x3@example.com");
    const { temporaryPassword } = await (await issue(x.userId)).json();
    await setTemporaryPasswordState(test.db, x.userId, {
      tempPasswordExpiresAt: new Date(Date.now() - 1),
    });
    const response = await signIn(
      " X3@example.com ",
      correct ? temporaryPassword : "wrong-password",
    );
    expect(response.status).toBe(401);
    expect((await response.json()).code).toBe("TEMPORARY_PASSWORD_EXPIRED");
    expect((await countUserRows(test.db, x.userId)).sessions).toBe(0);
  });

  it("심바가 다시 만들면 새 24시간이다", async () => {
    const x = await test.signUpApprovedUser("x4@example.com");
    await issue(x.userId);
    await setTemporaryPasswordState(test.db, x.userId, {
      tempPasswordExpiresAt: new Date(Date.now() - 1),
    });
    const { temporaryPassword } = await (await issue(x.userId)).json();
    expect((await signIn("x4@example.com", temporaryPassword)).status).toBe(
      200,
    );
  });
});

describe("B3-19 4번: Apple·Google로만 들어온 계정에는 임시 비밀번호가 없다", () => {
  it("400 no_password_login이고 아무것도 바뀌지 않는다", async () => {
    const x = await test.signUpApprovedUser("social@example.com");
    // 소셜 로그인이 이어지며 비밀번호가 무효화된 계정과 같은 모양 (설계 3장)
    await clearCredentialPassword(test.db, x.userId);
    const response = await issue(x.userId);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "no_password_login",
    });
    expect(await credentialHash(x.userId)).toBeNull();
    expect((await readUserRow(test.db, x.userId))?.mustChangePassword).toBe(
      false,
    );
    expect((await countUserRows(test.db, x.userId)).sessions).toBe(1);
  });
});

describe("B3-19: 승인된 사용자가 아니면 not_found, 주소 값이 틀리면 invalid_input", () => {
  it("신청자·없는 id", async () => {
    const applicant = await test.signUpApplicant("applicant@example.com");
    for (const id of [applicant.userId, "no-such-user"]) {
      const response = await issue(id);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ok: false, reason: "not_found" });
    }
    expect(
      (await readUserRow(test.db, applicant.userId))?.mustChangePassword,
    ).toBe(false);
  });

  it("주소 값이 틀림", async () => {
    const response = await issue("bad id!");
    expect(response.status).toBe(400);
  });
});
