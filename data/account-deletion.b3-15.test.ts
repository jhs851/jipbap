import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  aiUsage,
  assistantLogs,
  authAccounts,
  authSessions,
  authUsers,
  bodyProfiles,
  consentRecords,
  conversations,
  conversationTurns,
  deletedAccounts,
  deletedWeightDates,
  ingredientCoupangProducts,
  ingredients,
  mealRatings,
  personalDataErasures,
  planItems,
  recipeIdempotencyKeys,
  recipes,
  rememberedMeals,
  shoppingChecks,
  weeklyPlans,
  weightRecords,
} from "../db/schema.ts";
import { seedUserDefaults } from "../db/seed/seed-database.ts";
import { insertWeekPlan } from "../db/testing/insert-week-plan.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../db/testing/test-database.ts";
import { TERMS_VERSION, type UserId } from "../domain/account.ts";
import {
  DELETED_ACCOUNT_RETENTION_MS,
  deleteAccount,
  purgeExpiredDeletedAccountIds,
} from "./account-deletion.ts";
import { type Auth, createAuth } from "./auth-core.ts";
import type { RevocationDeps } from "./social-token-revocation.ts";
import { nextClientIp } from "./testing/client-ip.ts";

// B3-15 계정 삭제 (docs/v3-auth-design.md 6장). 실제 로그인 라이브러리 인스턴스를 메모리 DB에 붙여 `/api/auth/delete-user`로 지운다.
// Apple·Google 토큰 취소는 가짜 fetch로 받는다(네트워크에 나가지 않는다).

const BASE = "http://localhost:3000";
const PASSWORD = "password-123";
const OUT_DAY = ["eat_out", "skip", "eat_out"] as const;
let test: TestDatabase;
let auth: Auth;
let clock = new Date();
const fetched: { url: string; body: string }[] = [];
let fetchStatus = 200;
const logs: string[] = [];

function revocation(): RevocationDeps {
  return {
    fetch: async (input, init) => {
      fetched.push({ url: String(input), body: String(init?.body ?? "") });
      return new Response(null, { status: fetchStatus });
    },
    apple: null,
    now: () => clock,
    log: (message) => logs.push(message),
  };
}

beforeAll(async () => {
  test = await createTestDatabase();
  auth = createAuth({
    db: test.db,
    secret: "test-secret-0123456789-abcdefghijklmnop",
    baseURL: BASE,
    now: () => clock,
    revocation,
  });
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

beforeEach(async () => {
  // 가리키는 쪽부터 지운다 (account-deletion.ts와 같은 순서)
  await test.db.delete(weeklyPlans);
  await test.db.delete(recipes);
  await test.db.delete(authUsers);
  await test.db.delete(deletedAccounts);
  await test.db.delete(personalDataErasures);
  fetched.length = 0;
  logs.length = 0;
  fetchStatus = 200;
  clock = new Date();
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

function cookieOf(response: Response): string {
  const raw = response.headers
    .getSetCookie()
    .find((each) => each.includes("session_token"));
  if (raw === undefined) throw new Error("세션 쿠키가 없다");
  return raw.split(";")[0] ?? "";
}

/** 이메일로 신청해 승인된 사용자를 만들고, 모든 사용자별 표에 그 사람의 줄을 넣는다. */
async function approvedUserWithData(
  email: string,
): Promise<{ userId: UserId; cookie: string }> {
  const response = await post("/sign-up/email", {
    email,
    password: PASSWORD,
    name: "테스트",
    age14: true,
    termsVersion: TERMS_VERSION,
  });
  expect(response.status).toBe(200);
  const [user] = await test.db
    .select({ id: authUsers.id })
    .from(authUsers)
    .where(eq(authUsers.email, email));
  const userId = user?.id as UserId;
  await test.db
    .update(authUsers)
    .set({ status: "approved", approvedAt: new Date() })
    .where(eq(authUsers.id, userId));
  await seedUserDefaults(test.db, userId);
  await insertWeekPlan(test.db, {
    userId,
    weekStart: "2026-11-30",
    status: "confirmed",
    days: {
      mon: OUT_DAY,
      tue: OUT_DAY,
      wed: OUT_DAY,
      thu: OUT_DAY,
      fri: OUT_DAY,
      sat: OUT_DAY,
      sun: OUT_DAY,
    },
  });
  const [plan] = await test.db
    .select({ id: weeklyPlans.id })
    .from(weeklyPlans)
    .where(eq(weeklyPlans.userId, userId));
  const [recipe] = await test.db
    .select({ id: recipes.id })
    .from(recipes)
    .where(eq(recipes.userId, userId));
  const [ingredient] = await test.db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(eq(ingredients.userId, userId));
  const planId = plan?.id ?? 0;
  const recipeId = recipe?.id ?? 0;
  const ingredientId = ingredient?.id ?? 0;
  // 식단 칸에 레시피 한 칸(레시피를 가리키는 줄이 있어도 지워지는지 본다)
  await test.db.insert(planItems).values({
    planId,
    date: "2026-12-07",
    slot: "lunch",
    recipeId,
    kind: "recipe",
  });
  await test.db
    .insert(shoppingChecks)
    .values({ planId, ingredientId, haveAtHome: true });
  await test.db.insert(mealRatings).values({
    planId,
    date: "2026-11-30",
    slot: "lunch",
    recipeId,
    rating: "again",
  });
  await test.db.insert(rememberedMeals).values({
    userId,
    date: "2026-12-08",
    slot: "dinner",
    weekStart: "2026-12-07",
    kind: "eat_out",
  });
  await test.db.insert(ingredientCoupangProducts).values({
    ingredientId,
    url: "https://www.coupang.com/vp/products/1",
    unitAmount: 1,
    // 묶음 라 B3-55: 이름이 있는 줄도 표마다 세기에서 0이 된다(api-v3 12.5)
    productName: `상품-${email}`,
  });
  await test.db
    .insert(recipeIdempotencyKeys)
    .values({ userId, key: `key-${email}`, recipeId });
  // 휴지통의 레시피(v3 B3-22 8번): 그 사람의 레시피를 모두 숨긴다 (식단 칸이 가리키는 것과 아무도 가리키지 않는 것 모두)
  await test.db
    .update(recipes)
    .set({ hiddenAt: new Date() })
    .where(eq(recipes.userId, userId));
  await test.db
    .insert(consentRecords)
    .values({ userId, kind: "ai", version: "2026-12-01" });
  await test.db.insert(aiUsage).values({
    userId,
    kind: "assistant",
    model: "m",
    inputTokens: 1,
    outputTokens: 1,
    approxUsd: 0.01,
  });
  // 대화 기록과 지운 일 (B3-37 4번)
  const [conversation] = await test.db
    .insert(conversations)
    .values({ userId, lastActivityAt: new Date(), turnCount: 1 })
    .returning({ id: conversations.id });
  await test.db.insert(conversationTurns).values({
    conversationId: conversation?.id ?? 0,
    turnNo: 1,
    userText: "다음 주에 외식 하나 넣어 줘",
    replyKind: "clarification",
    replyText: "며칠이요?",
    status: "done",
    completedAt: new Date(),
  });
  await test.db
    .insert(personalDataErasures)
    .values({ userId, kind: "all_conversations" });
  // 말로 시키기 기록과 기록 동의 (묶음 바 B3-75, api-v3 19.6): 대화에 이어진 줄과 한 문장 일 줄
  await test.db
    .insert(consentRecords)
    .values({ userId, kind: "assistant_log", version: "2026-12-11" });
  await test.db.insert(assistantLogs).values([
    {
      userId,
      path: "conversation",
      entry: "first",
      conversationId: conversation?.id ?? 0,
      turnNo: 1,
      userText: "다음 주에 외식 하나 넣어 줘",
      context: {},
      durationMs: 1000,
      promptRef: {},
    },
    {
      userId,
      path: "sentence",
      entry: "first",
      userText: "수요일 저녁 외식",
      context: {},
      durationMs: 1000,
      promptRef: {},
    },
  ]);
  // 몸 정보와 몸무게 기록, ①·② 동의 (B3-40 7번, 공통 사실 1)
  await test.db.insert(bodyProfiles).values({
    userId,
    birthYear: 1991,
    sex: "male",
    heightCm: 175,
    heightSource: "manual",
    activity: "sedentary",
    strengthTraining: true,
    goalKind: "maintain",
    goalSetOn: "2026-12-07",
  });
  await test.db.insert(weightRecords).values({
    userId,
    date: "2026-12-07",
    weightKg: 75,
    source: "manual",
  });
  // 지운 날 표시 (B3-65 3번)
  await test.db
    .insert(deletedWeightDates)
    .values({ userId, date: "2026-12-05" });
  await test.db.insert(consentRecords).values([
    { userId, kind: "body_storage", version: "2026-12-07" },
    { userId, kind: "body_ai", version: "2026-12-07" },
  ]);
  // 쿠팡 위험 안내 동의 (묶음 라 B3-50 6번, api-v3 10.4). 확장 토큰 표는 라-4(B3-53, 0045)로 없어졌다.
  await test.db
    .insert(consentRecords)
    .values({ userId, kind: "auto_cart", version: "2026-12-10" });
  return { userId, cookie: cookieOf(response) };
}

/** 표마다 그 사람의 줄 수. 자식 표는 부모를 거쳐 센다. */
async function countRows(userId: string): Promise<Record<string, number>> {
  const queries: Record<string, ReturnType<typeof sql>> = {
    user: sql`select count(*)::int as n from "user" where id = ${userId}`,
    session: sql`select count(*)::int as n from session where user_id = ${userId}`,
    account: sql`select count(*)::int as n from account where user_id = ${userId}`,
    consent_records: sql`select count(*)::int as n from consent_records where user_id = ${userId}`,
    consent_records_auto_cart: sql`select count(*)::int as n from consent_records where user_id = ${userId} and kind = 'auto_cart'`,
    ai_usage: sql`select count(*)::int as n from ai_usage where user_id = ${userId}`,
    settings: sql`select count(*)::int as n from settings where user_id = ${userId}`,
    ingredients: sql`select count(*)::int as n from ingredients where user_id = ${userId}`,
    recipes: sql`select count(*)::int as n from recipes where user_id = ${userId}`,
    recipe_ingredients: sql`select count(*)::int as n from recipe_ingredients ri join recipes r on r.id = ri.recipe_id where r.user_id = ${userId}`,
    weekly_plans: sql`select count(*)::int as n from weekly_plans where user_id = ${userId}`,
    plan_items: sql`select count(*)::int as n from plan_items p join weekly_plans w on w.id = p.plan_id where w.user_id = ${userId}`,
    shopping_checks: sql`select count(*)::int as n from shopping_checks s join weekly_plans w on w.id = s.plan_id where w.user_id = ${userId}`,
    meal_ratings: sql`select count(*)::int as n from meal_ratings m join weekly_plans w on w.id = m.plan_id where w.user_id = ${userId}`,
    remembered_meals: sql`select count(*)::int as n from remembered_meals where user_id = ${userId}`,
    ingredient_coupang_products: sql`select count(*)::int as n from ingredient_coupang_products c join ingredients i on i.id = c.ingredient_id where i.user_id = ${userId}`,
    recipe_idempotency_keys: sql`select count(*)::int as n from recipe_idempotency_keys where user_id = ${userId}`,
    conversations: sql`select count(*)::int as n from conversations where user_id = ${userId}`,
    conversation_turns: sql`select count(*)::int as n from conversation_turns t join conversations c on c.id = t.conversation_id where c.user_id = ${userId}`,
    personal_data_erasures: sql`select count(*)::int as n from personal_data_erasures where user_id = ${userId}`,
    body_profiles: sql`select count(*)::int as n from body_profiles where user_id = ${userId}`,
    weight_records: sql`select count(*)::int as n from weight_records where user_id = ${userId}`,
    deleted_weight_dates: sql`select count(*)::int as n from deleted_weight_dates where user_id = ${userId}`,
    assistant_logs: sql`select count(*)::int as n from assistant_logs where user_id = ${userId}`,
    consent_records_assistant_log: sql`select count(*)::int as n from consent_records where user_id = ${userId} and kind = 'assistant_log'`,
  };
  const counts: Record<string, number> = {};
  for (const [name, query] of Object.entries(queries)) {
    const result = await test.db.execute<{ n: number }>(query);
    counts[name] = result.rows[0]?.n ?? 0;
  }
  return counts;
}

describe("B3-15 1번: 본인 확인을 거친 계정 삭제는 그 사람의 모든 줄을 지우고 다른 사람의 줄은 그대로다", () => {
  it("비밀번호 계정 + 비밀번호", async () => {
    const x = await approvedUserWithData("x@example.com");
    const y = await approvedUserWithData("y@example.com");
    const xBefore = await countRows(x.userId);
    const yBefore = await countRows(y.userId);
    // 모든 표에 X의 줄이 있었다 (빠진 표가 있으면 이 검사가 아무것도 증명하지 않는다)
    for (const [name, n] of Object.entries(xBefore)) {
      expect(n, name).toBeGreaterThan(0);
    }

    const response = await post(
      "/delete-user",
      { password: PASSWORD },
      x.cookie,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true });

    for (const [name, n] of Object.entries(await countRows(x.userId))) {
      expect(n, name).toBe(0);
    }
    expect(await countRows(y.userId)).toEqual(yBefore);
    // 지운 번호만 남는다 (이메일·이름 없음)
    const recorded = await test.db.select().from(deletedAccounts);
    expect(recorded.map((row) => row.userId)).toEqual([x.userId]);
    expect(Object.keys(recorded[0] ?? {}).sort()).toEqual([
      "deletedAt",
      "userId",
    ]);
    // 그 세션으로는 더 쓸 수 없다
    const session = await auth.handler(
      new Request(`${BASE}/api/auth/get-session`, {
        headers: { cookie: x.cookie },
      }),
    );
    expect(await session.json()).toBeNull();
  });

  it("비밀번호가 틀리면 400 INVALID_PASSWORD이고 아무것도 지우지 않는다", async () => {
    const x = await approvedUserWithData("x@example.com");
    const before = await countRows(x.userId);
    const response = await post(
      "/delete-user",
      { password: "wrong-password" },
      x.cookie,
    );
    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe("INVALID_PASSWORD");
    expect(await countRows(x.userId)).toEqual(before);
  });
});

describe("B3-15 2번: 본인 확인이 없으면 403 REAUTHENTICATION_REQUIRED이고 아무것도 지우지 않는다", () => {
  it("비밀번호 계정이 비밀번호 없이 부름 (방금 로그인했어도)", async () => {
    const x = await approvedUserWithData("x@example.com");
    const before = await countRows(x.userId);
    const response = await post("/delete-user", {}, x.cookie);
    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe("REAUTHENTICATION_REQUIRED");
    expect(await countRows(x.userId)).toEqual(before);
    expect(await test.db.select().from(deletedAccounts)).toEqual([]);
  });

  it("세션 없이 부르면 401이다", async () => {
    const response = await post("/delete-user", { password: PASSWORD });
    expect(response.status).toBe(401);
  });
});

describe("B3-15 2번: 비밀번호 없는 계정(Apple·Google)은 10분 안에 다시 로그인한 세션이어야 한다", () => {
  /** X의 비밀번호를 비우고 Google 로그인 수단을 붙인다 (소셜 로그인이 이어진 계정과 같은 모양). */
  async function socialOnly(email: string) {
    const x = await approvedUserWithData(email);
    await test.db
      .update(authAccounts)
      .set({ password: null })
      .where(eq(authAccounts.userId, x.userId));
    await test.db.insert(authAccounts).values({
      id: `google-${x.userId}`,
      accountId: `google-sub-${x.userId}`,
      providerId: "google",
      userId: x.userId,
      accessToken: "google-access-token",
      updatedAt: new Date(),
    });
    return x;
  }

  async function sessionAge(userId: string, ageMs: number) {
    await test.db
      .update(authSessions)
      .set({ createdAt: new Date(clock.getTime() - ageMs) })
      .where(eq(authSessions.userId, userId));
  }

  it.each([
    ["9분 59초 전 로그인 → 지워짐", 10 * 60 * 1000 - 1000, 200],
    ["10분 전 로그인 → 403", 10 * 60 * 1000, 403],
  ] as const)("%s", async (_label, ageMs, status) => {
    const x = await socialOnly("social@example.com");
    await sessionAge(x.userId, ageMs);
    const response = await post("/delete-user", {}, x.cookie);
    expect(response.status).toBe(status);
    expect((await countRows(x.userId)).user).toBe(status === 200 ? 0 : 1);
  });

  it("B3-15 3번: Google이면 연결을 끊고(토큰 취소), 취소가 실패해도 삭제는 끝나고 기록이 남는다", async () => {
    const x = await socialOnly("social@example.com");
    fetchStatus = 500;
    const response = await post("/delete-user", {}, x.cookie);
    expect(response.status).toBe(200);
    expect(fetched).toEqual([
      {
        url: "https://oauth2.googleapis.com/revoke",
        body: "token=google-access-token",
      },
    ]);
    expect(logs).toEqual([
      "[계정 삭제] Google 토큰 취소: 실패 — 삭제는 계속함",
    ]);
    // 기록에 계정 번호·이메일이 없다
    expect(logs.join("")).not.toContain(x.userId);
    expect(logs.join("")).not.toContain("social@example.com");
    expect((await countRows(x.userId)).user).toBe(0);
  });
});

describe("B3-15 4번: 삭제 중간에 실패하면 일부만 지워진 상태로 남지 않는다", () => {
  it("user 줄 삭제가 실패하면 지운 번호도 남지 않고 모든 줄이 그대로다", async () => {
    const x = await approvedUserWithData("x@example.com");
    const before = await countRows(x.userId);
    // user 삭제를 막는 트리거로 중간 실패를 만든다
    await test.db.execute(sql`
      create or replace function b3_15_fail() returns trigger language plpgsql as $$
      begin raise exception 'b3-15 test failure'; end $$`);
    await test.db.execute(
      sql`create trigger b3_15_fail before delete on "user" for each row execute function b3_15_fail()`,
    );
    try {
      await expect(
        deleteAccount(test.db, x.userId, { revocation: revocation() }),
      ).rejects.toThrow();
    } finally {
      await test.db.execute(sql`drop trigger b3_15_fail on "user"`);
    }
    expect(await countRows(x.userId)).toEqual(before);
    expect(await test.db.select().from(deletedAccounts)).toEqual([]);
  });
});

describe("B3-15 6·7번: 심바 계정도 지워지고, 같은 이메일로 다시 신청하면 새 신청자다", () => {
  it("관리자 계정 삭제 → 같은 이메일 재신청", async () => {
    const admin = await approvedUserWithData("admin@example.com");
    await test.db
      .update(authUsers)
      .set({ role: "admin" })
      .where(eq(authUsers.id, admin.userId));
    expect(
      (await post("/delete-user", { password: PASSWORD }, admin.cookie)).status,
    ).toBe(200);
    const again = await post("/sign-up/email", {
      email: "admin@example.com",
      password: PASSWORD,
      name: "다시",
      age14: true,
      termsVersion: TERMS_VERSION,
    });
    expect(again.status).toBe(200);
    const [user] = await test.db
      .select()
      .from(authUsers)
      .where(eq(authUsers.email, "admin@example.com"));
    expect(user?.id).not.toBe(admin.userId);
    expect(user?.status).toBe("pending");
    expect(user?.role).toBeNull();
    expect((await countRows(user?.id ?? "")).recipes).toBe(0);
  });
});

describe("B3-15 5번: 신청자의 신청 취소도 같은 삭제다", () => {
  it("승인 대기 신청자가 비밀번호로 지움", async () => {
    const response = await post("/sign-up/email", {
      email: "applicant@example.com",
      password: PASSWORD,
      name: "신청",
      age14: true,
      termsVersion: TERMS_VERSION,
    });
    const deleted = await post(
      "/delete-user",
      { password: PASSWORD },
      cookieOf(response),
    );
    expect(deleted.status).toBe(200);
    expect(
      await test.db
        .select()
        .from(authUsers)
        .where(eq(authUsers.email, "applicant@example.com")),
    ).toEqual([]);
    expect(await test.db.select().from(deletedAccounts)).toHaveLength(1);
  });
});

describe("지운 계정 번호는 90일 남는다", () => {
  it("90일이 지난 번호만 지운다", async () => {
    const now = new Date("2026-12-01T00:00:00Z");
    await test.db.insert(deletedAccounts).values([
      {
        userId: "old",
        deletedAt: new Date(now.getTime() - DELETED_ACCOUNT_RETENTION_MS - 1),
      },
      {
        userId: "edge",
        deletedAt: new Date(now.getTime() - DELETED_ACCOUNT_RETENTION_MS),
      },
      { userId: "new", deletedAt: now },
    ]);
    expect(await purgeExpiredDeletedAccountIds(test.db, now)).toBe(1);
    expect(
      (await test.db.select().from(deletedAccounts))
        .map((row) => row.userId)
        .sort(),
    ).toEqual(["edge", "new"]);
  });
});
