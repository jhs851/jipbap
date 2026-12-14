import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../../app/api/_shared/testing/route-request.ts";
import { makeAdmin, readUserRow } from "../../data/testing/account-rows.ts";
import { nextClientIp } from "../../data/testing/client-ip.ts";
import { setUpRouteTestDatabase } from "../../data/testing/route-test-database.ts";
import { authSessions, authUsers, recipes } from "../../db/schema.ts";
import {
  DEV_ADMIN,
  devAdminExists,
  ensureDevAdmin,
  generateDevAdminPassword,
  verifyDevAdmin,
} from "./account.ts";

// B3-56 개발용 관리자 계정 (docs/api-v3.md 21장). 메모리 DB(PGlite)에서 실제 route.ts로 본다. 개발·운영 DB에는 닿지 않는다.
// 접속 대상(운영 거절)은 target.test.ts, 비밀번호 파일은 password-file.test.ts.

vi.mock(
  "../../db/client.ts",
  async () => (await import("../../data/testing/app-db-mock.ts")).appDbMock,
);

const authRoute = await import("../../app/api/auth/[...all]/route.ts");
const meRoute = await import("../../app/api/me/route.ts");
const usersRoute = await import("../../app/api/admin/users/route.ts");
const featuresRoute = await import(
  "../../app/api/admin/users/[userId]/features/route.ts"
);

const BASE = "http://localhost:3000";
const test = setUpRouteTestDatabase({ today: "2026-12-14" });

/** 앱의 이메일 로그인 (앱과 같은 주소). 성공하면 세션 쿠키. */
async function signIn(password: string): Promise<string | null> {
  const response = await authRoute.POST(
    new Request(`${BASE}/api/auth/sign-in/email`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: BASE,
        "x-forwarded-for": nextClientIp(),
      },
      body: JSON.stringify({ email: DEV_ADMIN.email, password }),
    }),
  );
  if (response.status !== 200) return null;
  return (
    response.headers
      .getSetCookie()
      .find((each) => each.includes("session_token"))
      ?.split(";")[0] ?? null
  );
}

async function devAdminId(): Promise<string> {
  const [row] = await test.db
    .select({ id: authUsers.id })
    .from(authUsers)
    .where(eq(authUsers.email, DEV_ADMIN.email));
  if (row === undefined) throw new Error("계정이 없다");
  return row.id;
}

describe("B3-56 1번: 사람이 앱으로 로그인하는 관리자 계정, 승인 화면이 보인다", () => {
  it("만들면 승인됨·관리자이고, 그 비밀번호로 앱 로그인 → /api/me role admin → 승인 화면의 사용자 목록 200", async () => {
    const password = generateDevAdminPassword();
    const result = await ensureDevAdmin(test.db, {
      password,
      resetPassword: false,
      clientIp: nextClientIp(),
    });
    expect(result).toMatchObject({ created: true, passwordChanged: false });

    const cookie = await signIn(password);
    expect(cookie).not.toBeNull();
    const me = await meRoute.GET(
      apiRequest("GET", "/api/me", { cookie: cookie ?? "" }),
    );
    expect(me.status).toBe(200);
    expect((await me.json()).me).toMatchObject({
      status: "approved",
      role: "admin",
    });
    const users = await usersRoute.GET(
      apiRequest("GET", "/api/admin/users", { cookie: cookie ?? "" }),
    );
    expect(users.status).toBe(200);

    // 승인 API처럼 기본 레시피를 그 사람의 것으로 받았고, AI·자동 담기는 꺼져 있다(실제 AI가 이 계정으로 불리지 않게)
    const row = await readUserRow(test.db, await devAdminId());
    expect(row).toMatchObject({ aiEnabled: false, autoCartEnabled: false });
    const own = await test.db
      .select({ id: recipes.id })
      .from(recipes)
      .where(eq(recipes.userId, await devAdminId()));
    expect(own.length).toBeGreaterThan(0);
    // 가입 때 생긴 세션은 남기지 않는다 (위 로그인 세션 하나만)
    const sessions = await test.db
      .select({ id: authSessions.id })
      .from(authSessions)
      .where(eq(authSessions.userId, await devAdminId()));
    expect(sessions).toHaveLength(1);
  });

  it("verifyDevAdmin: 맞는 비밀번호는 로그인됨, 틀린 비밀번호는 아님. 확인용 세션은 남기지 않고 다른 세션은 그대로", async () => {
    const password = generateDevAdminPassword();
    await ensureDevAdmin(test.db, {
      password,
      resetPassword: false,
      clientIp: nextClientIp(),
    });
    const appCookie = await signIn(password);
    expect(appCookie).not.toBeNull();

    expect(await verifyDevAdmin(test.db, password, nextClientIp())).toEqual({
      exists: true,
      approved: true,
      admin: true,
      signIn: true,
    });
    expect(
      (await verifyDevAdmin(test.db, "wrong-password-0000", nextClientIp()))
        .signIn,
    ).toBe(false);
    const sessions = await test.db
      .select({ id: authSessions.id })
      .from(authSessions)
      .where(eq(authSessions.userId, await devAdminId()));
    expect(sessions).toHaveLength(1);
  });
});

describe("B3-56 4번: 그 계정으로 승인 화면 스위치(X의 AI·자동 담기)를 켜고 끈다", () => {
  it("PUT /api/admin/users/{X}/features가 200이고 X의 줄이 바뀐다", async () => {
    const password = generateDevAdminPassword();
    await ensureDevAdmin(test.db, {
      password,
      resetPassword: false,
      clientIp: nextClientIp(),
    });
    const cookie = (await signIn(password)) ?? "";
    const x = test.userId;

    for (const body of [
      { aiEnabled: true, autoCartEnabled: true },
      { aiEnabled: false },
      { autoCartEnabled: false },
    ]) {
      const response = await featuresRoute.PUT(
        jsonRequest("PUT", `/api/admin/users/${x}/features`, body, { cookie }),
        routeParams({ userId: x }),
      );
      expect(response.status).toBe(200);
    }
    expect(await readUserRow(test.db, x)).toMatchObject({
      aiEnabled: false,
      autoCartEnabled: false,
    });
  });
});

describe("B3-56 5번: 지워진 뒤 다시 만들기, 비밀번호 바꾸기", () => {
  it("계정이 지워졌으면(개발 DB 복원 등) 같은 비밀번호로 다시 만든다 — 심바의 비밀번호 관리자 항목은 그대로 맞다", async () => {
    const password = generateDevAdminPassword();
    await ensureDevAdmin(test.db, {
      password,
      resetPassword: false,
      clientIp: nextClientIp(),
    });
    // 복원으로 계정이 사라진 것을 흉내 낸다 (레시피 → 계정 순서, 재료 등은 계정을 따라 지워진다)
    const id = await devAdminId();
    await test.db.delete(recipes).where(eq(recipes.userId, id));
    await test.db.delete(authUsers).where(eq(authUsers.id, id));
    expect(await devAdminExists(test.db)).toBe(false);

    const again = await ensureDevAdmin(test.db, {
      password,
      resetPassword: false,
      clientIp: nextClientIp(),
    });
    expect(again.created).toBe(true);
    expect(await signIn(password)).not.toBeNull();
  });

  it("이미 있으면 다시 돌려도 비밀번호는 그대로이고, 관리자·승인됨이 아니게 바뀌었으면 되돌린다", async () => {
    const password = generateDevAdminPassword();
    await ensureDevAdmin(test.db, {
      password,
      resetPassword: false,
      clientIp: nextClientIp(),
    });
    await test.db
      .update(authUsers)
      .set({ role: null })
      .where(eq(authUsers.email, DEV_ADMIN.email));

    const again = await ensureDevAdmin(test.db, {
      password: generateDevAdminPassword(),
      resetPassword: false,
      clientIp: nextClientIp(),
    });
    expect(again).toMatchObject({ created: false, passwordChanged: false });
    expect(await verifyDevAdmin(test.db, password, nextClientIp())).toEqual({
      exists: true,
      approved: true,
      admin: true,
      signIn: true,
    });
  });

  it("resetPassword면 새 비밀번호로만 로그인되고, 옛 비밀번호로 연 세션은 끊긴다", async () => {
    const oldPassword = generateDevAdminPassword();
    await ensureDevAdmin(test.db, {
      password: oldPassword,
      resetPassword: false,
      clientIp: nextClientIp(),
    });
    const oldCookie = (await signIn(oldPassword)) ?? "";
    const newPassword = generateDevAdminPassword();
    const changed = await ensureDevAdmin(test.db, {
      password: newPassword,
      resetPassword: true,
      clientIp: nextClientIp(),
    });
    expect(changed).toMatchObject({ created: false, passwordChanged: true });
    expect(await signIn(oldPassword)).toBeNull();
    expect(await signIn(newPassword)).not.toBeNull();
    const me = await meRoute.GET(
      apiRequest("GET", "/api/me", { cookie: oldCookie }),
    );
    expect(me.status).toBe(401);
  });

  it("다른 관리자(심바 계정 등)는 건드리지 않는다", async () => {
    await makeAdmin(test.db, test.userId);
    await ensureDevAdmin(test.db, {
      password: generateDevAdminPassword(),
      resetPassword: false,
      clientIp: nextClientIp(),
    });
    expect(await readUserRow(test.db, test.userId)).toMatchObject({
      role: "admin",
    });
  });
});

describe("비밀번호", () => {
  it("새 비밀번호는 24글자, 매번 다르다", () => {
    const a = generateDevAdminPassword();
    expect(a).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(generateDevAdminPassword()).not.toBe(a);
  });
});
