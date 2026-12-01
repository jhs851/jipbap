import { readdirSync } from "node:fs";
import { dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  countUserRows,
  insertIncompleteUser,
  makeAdmin,
  readUserRow,
} from "../../../data/testing/account-rows.ts";
import { setUpRouteTestDatabase } from "../../../data/testing/route-test-database.ts";
import { TERMS_VERSION } from "../../../domain/account.ts";
import { RATING_REMINDER_DEFAULTS } from "../../../domain/rating-reminder.ts";
import {
  apiRequest,
  jsonRequest,
  routeParams,
} from "../_shared/testing/route-request.ts";

// B3-12 승인 API (docs/api-v3.md 3.2, docs/v3-auth-design.md 1.3·1.7·6장).
// test.userId(요청이 저절로 싣는 세션)를 관리자로 두고 부른다. 관리자가 아닌 경우는 그 계정을 일반 사용자로 되돌리거나 다른 쿠키를 싣는다.

vi.mock(
  "../../../db/client.ts",
  async () => (await import("../../../data/testing/app-db-mock.ts")).appDbMock,
);

const applicantsRoute = await import("./applicants/route.ts");
const approveRoute = await import("./applicants/[userId]/approve/route.ts");
const rejectRoute = await import("./applicants/[userId]/reject/route.ts");
const usersRoute = await import("./users/route.ts");
const featuresRoute = await import("./users/[userId]/features/route.ts");
const temporaryPasswordRoute = await import(
  "./users/[userId]/temporary-password/route.ts"
);
const meRoute = await import("../me/route.ts");
const settingsRoute = await import("../settings/route.ts");
const regenerateRoute = await import(
  "../weeks/[weekStart]/plan/regenerate/route.ts"
);
const signUpRoute = await import("../auth/[...all]/route.ts");

const TODAY = "2026-12-02";
const NEXT_WEEK = "2026-12-07";

const test = setUpRouteTestDatabase({ today: TODAY });

beforeEach(async () => {
  await makeAdmin(test.db, test.userId);
});

function approve(userId: string, headers: Record<string, string> = {}) {
  return approveRoute.POST(
    jsonRequest("POST", `/api/admin/applicants/${userId}/approve`, {}, headers),
    routeParams({ userId }),
  );
}

function reject(userId: string, headers: Record<string, string> = {}) {
  return rejectRoute.POST(
    jsonRequest("POST", `/api/admin/applicants/${userId}/reject`, {}, headers),
    routeParams({ userId }),
  );
}

function setFeatures(
  userId: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return featuresRoute.PUT(
    jsonRequest("PUT", `/api/admin/users/${userId}/features`, body, headers),
    routeParams({ userId }),
  );
}

describe("B3-12 2번: 관리자가 아니면 승인 화면용 API가 모두 거절되고 아무것도 바뀌지 않는다", () => {
  /** 관리자 주소 하나씩 부른다. 대상은 신청자 한 명(승인·거절)과 승인된 사용자 한 명(기능). */
  function adminCalls(target: { applicant: string; approved: string }) {
    return [
      [
        "GET /api/admin/applicants",
        (headers: Record<string, string>) =>
          applicantsRoute.GET(
            apiRequest("GET", "/api/admin/applicants", headers),
          ),
      ],
      [
        "POST …/approve",
        (headers: Record<string, string>) => approve(target.applicant, headers),
      ],
      [
        "POST …/reject",
        (headers: Record<string, string>) => reject(target.applicant, headers),
      ],
      [
        "GET /api/admin/users",
        (headers: Record<string, string>) =>
          usersRoute.GET(apiRequest("GET", "/api/admin/users", headers)),
      ],
      [
        "PUT …/features",
        (headers: Record<string, string>) =>
          setFeatures(target.approved, { aiEnabled: true }, headers),
      ],
      [
        "POST …/temporary-password (B3-19 5번)",
        (headers: Record<string, string>) =>
          temporaryPasswordRoute.POST(
            jsonRequest(
              "POST",
              `/api/admin/users/${target.approved}/temporary-password`,
              {},
              headers,
            ),
            routeParams({ userId: target.approved }),
          ),
      ],
    ] as const;
  }

  it.each([
    ["일반 승인된 사용자", "normal", 403, "not_admin"],
    ["신청자", "applicant", 403, "pending_approval"],
    ["세션 없음", "none", 401, "unauthenticated"],
  ] as const)("%s", async (_label, who, status, reason) => {
    const applicant = await test.signUpApplicant("applicant@example.com");
    const normal = await test.signUpApprovedUser("normal@example.com");
    const cookie =
      who === "normal"
        ? normal.cookie
        : who === "applicant"
          ? applicant.cookie
          : "";
    for (const [label, call] of adminCalls({
      applicant: applicant.userId,
      approved: normal.userId,
    })) {
      const response = await call({ cookie });
      expect(response.status, label).toBe(status);
      expect(await response.json(), label).toEqual({ ok: false, reason });
    }
    // 아무것도 바뀌지 않았다: 신청자는 그대로 대기이고 데이터가 없다, 일반 사용자의 AI는 꺼진 그대로
    expect((await readUserRow(test.db, applicant.userId))?.status).toBe(
      "pending",
    );
    expect(await countUserRows(test.db, applicant.userId)).toMatchObject({
      recipes: 0,
      ingredients: 0,
      settings: 0,
    });
    expect((await readUserRow(test.db, normal.userId))?.aiEnabled).toBe(false);
  });

  it("관리자 역할이 지워지면 다음 요청부터 not_admin이다", async () => {
    const before = await applicantsRoute.GET(
      apiRequest("GET", "/api/admin/applicants"),
    );
    expect(before.status).toBe(200);
    await test.db.execute(`update "user" set role = 'user'`);
    const after = await applicantsRoute.GET(
      apiRequest("GET", "/api/admin/applicants"),
    );
    expect(after.status).toBe(403);
    expect((await after.json()).reason).toBe("not_admin");
  });
});

describe("B3-12 1번: 신청자 목록과 승인된 사용자 목록", () => {
  it("신청자만 신청 시각 순으로 온다 (신청서 전·승인된 계정은 빠진다)", async () => {
    const first = await test.signUpApplicant("first@example.com");
    const second = await test.signUpApplicant("second@example.com");
    // 신청 시각을 거꾸로 두어 순서가 만든 순서가 아니라 신청 시각인지 본다
    await test.db.execute(
      `update "user" set applied_at = '2026-12-01T00:00:00Z' where id = '${second.userId}'`,
    );
    await insertIncompleteUser(test.db, "incomplete-user");
    await test.signUpApprovedUser("approved@example.com");

    const response = await applicantsRoute.GET(
      apiRequest("GET", "/api/admin/applicants"),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.view.map((each: { userId: string }) => each.userId)).toEqual([
      second.userId,
      first.userId,
    ]);
    expect(body.view[0]).toEqual({
      userId: second.userId,
      name: "테스트",
      email: "second@example.com",
      provider: "email",
      appliedAt: "2026-12-01T00:00:00.000Z",
    });
  });

  it("승인된 사용자 목록에는 이름·승인 시각·AI 켜짐·자동 담기·비밀번호 여부가 온다", async () => {
    const applicant = await test.signUpApplicant("member@example.com");
    await approve(applicant.userId);
    await test.signUpApplicant("waiting@example.com");

    const response = await usersRoute.GET(
      apiRequest("GET", "/api/admin/users"),
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    const ids = body.view.map((each: { userId: string }) => each.userId);
    expect(ids).toContain(test.userId);
    expect(ids).toContain(applicant.userId);
    expect(ids).toHaveLength(2);
    const member = body.view.find(
      (each: { userId: string }) => each.userId === applicant.userId,
    );
    expect(member).toMatchObject({
      name: "테스트",
      aiEnabled: false,
      autoCartEnabled: false,
      hasPassword: true,
      isSelf: false,
    });
    expect(typeof member.approvedAt).toBe("string");
    // 부른 관리자 자신의 줄만 isSelf (이름이 "테스트"로 같아도 가른다)
    const self = body.view.find(
      (each: { userId: string }) => each.userId === test.userId,
    );
    expect(self.isSelf).toBe(true);
    expect(self.name).toBe(member.name);
  });
});

describe("B3-12 3·5번: 승인", () => {
  it("승인됨·AI 꺼짐이 되고 기본 레시피 19·재료 23·설정 한 줄이 그 사람의 것으로 복사된다", async () => {
    const applicant = await test.signUpApplicant("new@example.com");
    // 관리자가 고친 레시피는 복사되지 않는다: 관리자의 레시피 이름을 바꿔 둔다
    await test.db.execute(
      `update recipes set name = name || ' (심바 고침)' where user_id = '${test.userId}'`,
    );

    const response = await approve(applicant.userId);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });

    const user = await readUserRow(test.db, applicant.userId);
    expect(user).toMatchObject({
      status: "approved",
      aiEnabled: false,
      autoCartEnabled: false,
    });
    expect(user?.approvedAt).toBeInstanceOf(Date);
    expect(await countUserRows(test.db, applicant.userId)).toMatchObject({
      recipes: 19,
      ingredients: 23,
      settings: 1,
    });
    const copied = await test.db.execute(
      `select count(*)::int as n from recipes where user_id = '${applicant.userId}' and name like '%(심바 고침)'`,
    );
    expect(copied.rows[0]).toEqual({ n: 0 });
  });

  it("새 사용자의 설정은 코드의 기본값이고 싫어하는 재료는 빈 칸이다. 관리자(다른 계정)의 설정은 하나도 들어가지 않는다", async () => {
    // 관리자의 설정을 모든 칸에서 기본값과 다르게 둔다. 싫어하는 재료는 심바의 문장(SPEC 3장) 그대로다
    await test.db.execute(
      `update settings set daily_kcal = 2222, daily_protein_g = 123, cheat_weekday = 'wed', cheat_slot = 'dinner',
         daily_carb_g = 222, daily_fat_g = 77, lunch_rating_reminder_enabled = false, lunch_rating_reminder_time = '13:30',
         dinner_rating_reminder_enabled = false, dinner_rating_reminder_time = '20:30'
       where user_id = '${test.userId}'`,
    );
    const adminBefore = await (
      await settingsRoute.GET(apiRequest("GET", "/api/settings"))
    ).json();
    expect(adminBefore.view.dislikedIngredients).toBe(
      SEED_DISLIKED_INGREDIENTS,
    );

    const applicant = await test.signUpApplicant("fresh@example.com");
    await approve(applicant.userId);

    const response = await settingsRoute.GET(
      apiRequest("GET", "/api/settings", { cookie: applicant.cookie }),
    );
    expect(await response.json()).toEqual({
      ok: true,
      view: {
        // 코드의 기본값 (db/seed/settings.ts. app/에서는 db/를 import하지 않아 값으로 적는다)
        dailyKcal: 1800,
        dailyProteinG: 165,
        cheatWeekday: "sun",
        cheatSlot: "lunch",
        dailyCarbG: 150,
        dailyFatG: 50,
        dislikedIngredients: "",
        ratingReminders: RATING_REMINDER_DEFAULTS,
      },
    });
    // 관리자의 설정은 그대로다
    expect(
      await (
        await settingsRoute.GET(apiRequest("GET", "/api/settings"))
      ).json(),
    ).toEqual(adminBefore);
  });

  it("승인된 사람으로 새로 짜기가 실패 없이 된다", async () => {
    const applicant = await test.signUpApplicant("planner@example.com");
    await approve(applicant.userId);

    const response = await regenerateRoute.POST(
      jsonRequest(
        "POST",
        `/api/weeks/${NEXT_WEEK}/plan/regenerate`,
        {},
        { cookie: applicant.cookie },
      ),
      routeParams({ weekStart: NEXT_WEEK }),
    );
    expect(response.status).toBe(200);
    expect((await response.json()).ok).toBe(true);
  });

  it("두 번 승인해도 복사가 두 번 되지 않는다", async () => {
    const applicant = await test.signUpApplicant("twice@example.com");
    expect(await (await approve(applicant.userId)).json()).toEqual({
      ok: true,
    });
    const approvedAt = (await readUserRow(test.db, applicant.userId))
      ?.approvedAt;
    expect(await (await approve(applicant.userId)).json()).toEqual({
      ok: true,
    });
    expect(await countUserRows(test.db, applicant.userId)).toMatchObject({
      recipes: 19,
      ingredients: 23,
      settings: 1,
    });
    expect((await readUserRow(test.db, applicant.userId))?.approvedAt).toEqual(
      approvedAt,
    );
  });

  it("동시에 두 번 눌러도 복사는 한 번이다", async () => {
    const applicant = await test.signUpApplicant("race@example.com");
    const [a, b] = await Promise.all([
      approve(applicant.userId),
      approve(applicant.userId),
    ]);
    expect(await a.json()).toEqual({ ok: true });
    expect(await b.json()).toEqual({ ok: true });
    expect(await countUserRows(test.db, applicant.userId)).toMatchObject({
      recipes: 19,
      ingredients: 23,
      settings: 1,
    });
  });

  it("없는 id·신청서 전은 200 not_found, 모양이 틀린 id는 400", async () => {
    expect(await (await approve("no-such-user")).json()).toEqual({
      ok: false,
      reason: "not_found",
    });
    await insertIncompleteUser(test.db, "incomplete-user");
    expect(await (await approve("incomplete-user")).json()).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect((await readUserRow(test.db, "incomplete-user"))?.status).toBe(
      "incomplete",
    );
    const malformed = await approve("a b");
    expect(malformed.status).toBe(400);
    expect((await malformed.json()).reason).toBe("invalid_input");
  });
});

/** 트랜잭션을 여는 DB·트랜잭션 객체 (spyOn으로 감쌀 메서드만). */
type Transactional = {
  transaction(
    work: (tx: Transactional) => Promise<unknown>,
    config?: unknown,
  ): Promise<unknown>;
};

describe("B3-12 4번: 승인 도중 복사가 실패하면 신청자 그대로이고 일부만 복사된 줄이 없다", () => {
  it("복사(안쪽 트랜잭션)가 다 넣은 뒤 실패해도 전부 되돌아가고, 다시 승인하면 된다", async () => {
    const applicant = await test.signUpApplicant("fail@example.com");
    vi.spyOn(console, "error").mockImplementation(() => {});
    // 승인 트랜잭션 안에서 복사(seedUserDefaults의 안쪽 트랜잭션)가 줄을 모두 넣은 뒤 던지게 한다
    const db = test.db as unknown as Transactional;
    const outer = db.transaction.bind(db);
    vi.spyOn(db, "transaction").mockImplementation((work, config) =>
      outer(async (tx) => {
        const inner = tx.transaction.bind(tx);
        vi.spyOn(tx, "transaction").mockImplementation((innerWork) =>
          inner(async (innerTx) => {
            await innerWork(innerTx);
            throw new Error("복사 실패 (테스트)");
          }),
        );
        return work(tx);
      }, config),
    );

    const failed = await approve(applicant.userId);
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ ok: false, reason: "unexpected" });
    expect((await readUserRow(test.db, applicant.userId))?.status).toBe(
      "pending",
    );
    expect(await countUserRows(test.db, applicant.userId)).toMatchObject({
      recipes: 0,
      ingredients: 0,
      settings: 0,
    });

    vi.mocked(db.transaction).mockRestore();
    expect(await (await approve(applicant.userId)).json()).toEqual({
      ok: true,
    });
    expect(await countUserRows(test.db, applicant.userId)).toMatchObject({
      recipes: 19,
      ingredients: 23,
      settings: 1,
    });
  });
});

describe("B3-12 6번: 거절", () => {
  it("계정·세션·로그인 수단이 바로 지워지고, 같은 이메일로 다시 신청할 수 있다", async () => {
    const applicant = await test.signUpApplicant("again@example.com");
    expect(await countUserRows(test.db, applicant.userId)).toMatchObject({
      sessions: 1,
      accounts: 1,
    });

    const response = await reject(applicant.userId);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(await readUserRow(test.db, applicant.userId)).toBeUndefined();
    expect(await countUserRows(test.db, applicant.userId)).toMatchObject({
      sessions: 0,
      accounts: 0,
    });
    // 지워진 계정의 세션은 더 쓰지 못한다
    const me = await meRoute.GET(
      apiRequest("GET", "/api/me", { cookie: applicant.cookie }),
    );
    expect(me.status).toBe(401);

    // 같은 이메일로 다시 신청: 새 계정이 승인 대기로 생긴다
    const again = await signUpRoute.POST(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          "x-forwarded-for": "203.0.113.250",
        },
        body: JSON.stringify({
          email: "again@example.com",
          password: "password-456",
          name: "다시",
          age14: true,
          termsVersion: TERMS_VERSION,
        }),
      }),
    );
    expect(again.status).toBe(200);
    const list = await (
      await applicantsRoute.GET(apiRequest("GET", "/api/admin/applicants"))
    ).json();
    expect(list.view).toHaveLength(1);
    expect(list.view[0]).toMatchObject({
      email: "again@example.com",
      name: "다시",
    });
    expect(list.view[0].userId).not.toBe(applicant.userId);
  });

  it("승인된 사람·신청서 전·없는 id는 not_found이고 그대로 남는다", async () => {
    const member = await test.signUpApprovedUser("member@example.com");
    await insertIncompleteUser(test.db, "incomplete-user");
    for (const userId of [member.userId, "incomplete-user", "no-such-user"]) {
      expect(await (await reject(userId)).json(), userId).toEqual({
        ok: false,
        reason: "not_found",
      });
    }
    expect((await readUserRow(test.db, member.userId))?.status).toBe(
      "approved",
    );
    expect(await readUserRow(test.db, "incomplete-user")).toBeDefined();
  });
});

describe("B3-12 7번: 관리자의 내 상태에 대기 신청 수", () => {
  it("관리자에게는 pendingApplicants, 다른 계정에는 칸이 없다", async () => {
    await test.signUpApplicant("a@example.com");
    await test.signUpApplicant("b@example.com");
    const admin = await (
      await meRoute.GET(apiRequest("GET", "/api/me"))
    ).json();
    expect(admin.me.pendingApplicants).toBe(2);

    const normal = await test.signUpApprovedUser("normal@example.com");
    const other = await (
      await meRoute.GET(apiRequest("GET", "/api/me", { cookie: normal.cookie }))
    ).json();
    expect(other.me).not.toHaveProperty("pendingApplicants");
  });
});

describe("B3-12 8번: 승인된 사람을 신청자로 되돌리거나 지우는 길이 없다 (Q-T3-2 C)", () => {
  it("관리자 주소는 목록·승인·거절·기능 켜고 끄기·임시 비밀번호뿐이다", () => {
    const adminDir = dirname(fileURLToPath(import.meta.url));
    const routes = readdirSync(adminDir, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith("route.ts"))
      .map((file) => dirname(file).split(sep).join("/"))
      .sort();
    expect(routes).toEqual([
      "applicants",
      "applicants/[userId]/approve",
      "applicants/[userId]/reject",
      "users",
      "users/[userId]/features",
      "users/[userId]/temporary-password",
    ]);
  });

  it("기능 주소로 상태를 바꿀 수 없다 (모르는 칸만 보내면 400, 섞어 보내면 그 칸은 무시)", async () => {
    const member = await test.signUpApprovedUser("member@example.com");
    const onlyStatus = await setFeatures(member.userId, { status: "pending" });
    expect(onlyStatus.status).toBe(400);
    expect(
      await (
        await setFeatures(member.userId, {
          status: "pending",
          aiEnabled: true,
        })
      ).json(),
    ).toEqual({ ok: true });
    expect(await readUserRow(test.db, member.userId)).toMatchObject({
      status: "approved",
      aiEnabled: true,
    });
  });
});

describe("기능 켜고 끄기 (PUT /api/admin/users/{userId}/features)", () => {
  it("보낸 칸만 바뀐다", async () => {
    const member = await test.signUpApprovedUser("member@example.com");
    expect(
      await (await setFeatures(member.userId, { aiEnabled: true })).json(),
    ).toEqual({ ok: true });
    expect(await readUserRow(test.db, member.userId)).toMatchObject({
      aiEnabled: true,
      autoCartEnabled: false,
    });
    await setFeatures(member.userId, { autoCartEnabled: true });
    await setFeatures(member.userId, { aiEnabled: false });
    expect(await readUserRow(test.db, member.userId)).toMatchObject({
      aiEnabled: false,
      autoCartEnabled: true,
    });
  });

  it("신청자·없는 id는 not_found, 빈 본문·불리언 아닌 값은 400", async () => {
    const applicant = await test.signUpApplicant("waiting@example.com");
    expect(
      await (await setFeatures(applicant.userId, { aiEnabled: true })).json(),
    ).toEqual({ ok: false, reason: "not_found" });
    expect((await readUserRow(test.db, applicant.userId))?.aiEnabled).toBe(
      false,
    );
    expect(
      await (await setFeatures("no-such-user", { aiEnabled: true })).json(),
    ).toEqual({ ok: false, reason: "not_found" });
    for (const body of [{}, { aiEnabled: "true" }, { autoCartEnabled: 1 }]) {
      const response = await setFeatures(test.userId, body);
      expect(response.status, JSON.stringify(body)).toBe(400);
    }
  });
});
