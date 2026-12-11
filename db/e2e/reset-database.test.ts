import { PGlite } from "@electric-sql/pglite";
import { count, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "../../data/auth-core.ts";
import { MIGRATIONS_FOLDER } from "../migrations-folder.ts";
import * as schema from "../schema.ts";
import {
  ingredients,
  planItems,
  recipeIngredients,
  recipes,
  settings,
  shoppingChecks,
  weeklyPlans,
} from "../schema.ts";
import { SEED_DISLIKED_INGREDIENTS } from "../seed/settings.ts";
import { insertWeekPlan } from "../testing/insert-week-plan.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../testing/test-database.ts";
import { seedTestOwner, TEST_OWNER } from "../testing/test-owner.ts";
import { updateSettings } from "../testing/update-settings.ts";
import { E2E_ACCOUNT, E2E_AUTH_BASE_URL } from "./account.ts";
import {
  assertE2eMarker,
  createE2eMarker,
  hasE2eMarker,
  isEmptyDatabase,
} from "./marker.ts";
import {
  e2eAccountId,
  listAppTableNames,
  resetDatabase,
} from "./reset-database.ts";
import { readE2eServerEnv } from "./server-env.ts";

// B-21 4·5번: DB 초기화. 메모리 DB(PGlite)에서 검사한다. 실제 Supabase 프로젝트에 대고 시험하지 않는다.

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const DAY = ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"] as const;
const WEEK = {
  weekStart: "2026-11-30",
  status: "confirmed" as const,
  days: {
    mon: DAY,
    tue: DAY,
    wed: DAY,
    thu: DAY,
    fri: DAY,
    sat: DAY,
    sun: DAY,
  },
};

/** 식단, "집에 있음" 체크, 직접 추가한 레시피, 바꾼 설정이 든 DB를 만든다. */
async function fillWithUserData(test: TestDatabase) {
  await seedTestOwner(test.db);
  await insertWeekPlan(test.db, WEEK);
  const [plan] = await test.db.select().from(weeklyPlans);
  const [tofu] = await test.db
    .select()
    .from(ingredients)
    .where(eq(ingredients.name, "두부"));
  if (plan === undefined || tofu === undefined) throw new Error("준비 실패");
  await test.db
    .insert(shoppingChecks)
    .values({ planId: plan.id, ingredientId: tofu.id, haveAtHome: true });
  await test.db.insert(recipes).values({
    userId: TEST_OWNER,
    name: "직접 추가한 레시피",
    meal: "lunch",
    mainProtein: "chicken",
    kcal: 600,
    proteinG: 50,
  });
  await test.db.update(settings).set({ dailyKcal: 2000 });
}

async function snapshot(test: TestDatabase) {
  return {
    recipes: await test.db.select().from(recipes),
    ingredients: await test.db.select().from(ingredients),
    plans: await test.db.select().from(weeklyPlans),
    items: await test.db.select().from(planItems),
    checks: await test.db.select().from(shoppingChecks),
    settings: await test.db.select().from(settings),
  };
}

let test: TestDatabase;

afterEach(async () => {
  await test.close();
});

describe("E2E 테스트용 표시는 빈 DB에만 만들 수 있다", () => {
  // 빈 DB에 마이그레이션과 시드를 처음부터 넣어서, 다른 테스트 파일과 함께 돌면 기본 시간 제한(5초)을
  // 넘길 때가 있다. 이 테스트만 20초로 늘린다 (2026-11-29 결정). 전체 설정은 그대로다.
  it(
    "테이블이 하나도 없는 DB는 빈 DB이고 표시를 만들 수 있다",
    async () => {
      const client = new PGlite();
      const db = drizzle(client, { schema });
      test = { client, db, close: () => client.close() };

      expect(await isEmptyDatabase(db)).toBe(true);
      expect(await hasE2eMarker(db)).toBe(false);

      await createE2eMarker(db);

      expect(await hasE2eMarker(db)).toBe(true);
      // 표시가 생긴 뒤에 마이그레이션과 시드를 넣어도 표시는 남고, 다시 만들어도 그대로다.
      await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
      await resetDatabase(db);
      await createE2eMarker(db);
      expect(await hasE2eMarker(db)).toBe(true);
      expect(await isEmptyDatabase(db)).toBe(false);
    },
    MIGRATED_DATABASE_TIMEOUT_MS,
  );

  it(
    "이미 테이블이 있는 DB(개발용·운영용과 같은 상태)에는 표시를 만들지 않고 오류를 낸다",
    async () => {
      test = await createTestDatabase();
      await fillWithUserData(test);
      const before = await snapshot(test);

      await expect(createE2eMarker(test.db)).rejects.toThrow(
        "이미 테이블이 있어서 E2E 테스트용으로 표시할 수 없습니다",
      );

      expect(await hasE2eMarker(test.db)).toBe(false);
      expect(await snapshot(test)).toEqual(before);
    },
    MIGRATED_DATABASE_TIMEOUT_MS,
  );

  it(
    "마이그레이션만 적용되고 줄이 하나도 없는 DB도 빈 DB가 아니다",
    async () => {
      test = await createTestDatabase();
      expect(await isEmptyDatabase(test.db)).toBe(false);
      await expect(createE2eMarker(test.db)).rejects.toThrow();
    },
    MIGRATED_DATABASE_TIMEOUT_MS,
  );
});

describe("B-21 5번: 표시가 없는 DB에서는 초기화를 거부하고 아무것도 지우지 않는다", () => {
  beforeEach(async () => {
    test = await createTestDatabase();
    await fillWithUserData(test);
  }, MIGRATED_DATABASE_TIMEOUT_MS);

  it("운영용 DB와 같은 상태(데이터가 있고 표시가 없음)에서 초기화하면 오류가 나고 모든 줄이 그대로다", async () => {
    const before = await snapshot(test);
    expect(before.plans).toHaveLength(1);
    expect(before.items).toHaveLength(21);
    expect(before.recipes).toHaveLength(20);

    await expect(resetDatabase(test.db)).rejects.toThrow(
      "E2E 테스트용 표시가 없어서 초기화를 거부합니다",
    );

    expect(await snapshot(test)).toEqual(before);
  });

  it("표시 표는 있는데 줄이 없어도 거부한다", async () => {
    await test.db.execute(sql`create schema e2e`);
    await test.db.execute(
      sql`create table e2e.reset_marker (id integer primary key, note text)`,
    );
    const before = await snapshot(test);

    await expect(assertE2eMarker(test.db)).rejects.toThrow();
    await expect(resetDatabase(test.db)).rejects.toThrow();
    expect(await snapshot(test)).toEqual(before);
  });
});

describe("B-21 4번: 초기화하면 시드 직후 상태가 된다", () => {
  beforeEach(async () => {
    const client = new PGlite();
    const db = drizzle(client, { schema });
    test = { client, db, close: () => client.close() };
    // 로컬 서버(db/e2e/serve.ts)가 뜰 때와 같은 순서: 빈 DB에 표시 → 마이그레이션 → 시드.
    await createE2eMarker(db);
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    await fillWithUserData(test);
  });

  it("식단, 체크, 직접 추가한 레시피가 든 DB를 초기화하면 재료 23행, 레시피 19행, 설정 기본값이 있고 식단은 0개다", async () => {
    const before = await snapshot(test);
    expect(before.recipes).toHaveLength(20);
    expect(before.checks).toHaveLength(1);
    expect(before.settings[0]?.dailyKcal).toBe(2000);

    const seeded = await resetDatabase(test.db);

    expect(seeded).toEqual({
      ingredientsAdded: 23,
      recipesAdded: 19,
      settingsAdded: true,
      userId: expect.any(String),
    });
    const after = await snapshot(test);
    expect(after.ingredients).toHaveLength(23);
    expect(after.recipes).toHaveLength(19);
    expect(after.recipes.map((recipe) => recipe.name)).not.toContain(
      "직접 추가한 레시피",
    );
    expect(after.plans).toHaveLength(0);
    expect(after.items).toHaveLength(0);
    expect(after.checks).toHaveLength(0);
    expect(after.settings).toEqual([
      {
        // v3: 설정은 고정 계정(db/e2e/account.ts)의 것이다 (B3-11)
        userId: seeded.userId,
        dailyKcal: 1800,
        dailyProteinG: 165,
        cheatWeekday: "sun",
        cheatSlot: "lunch",
        // v2 D1 싫어하는 재료 문장도 시드 값으로 돌아온다 (B2-12)
        dislikedIngredients: SEED_DISLIKED_INGREDIENTS,
        // v2 A4 하루 탄수·지방 기준도 기본값이다 (B2-10)
        dailyCarbG: 150,
        dailyFatG: 50,
        // v2 평가 요청 알림도 처음 값이다 (B2-35)
        lunchRatingReminderEnabled: true,
        lunchRatingReminderTime: "14:00",
        dinnerRatingReminderEnabled: true,
        dinnerRatingReminderTime: "21:00",
      },
    ]);
    const [links] = await test.db
      .select({ value: count() })
      .from(recipeIngredients);
    expect(links?.value).toBe(87);
  });

  it("번호가 1부터 다시 시작한다: 레시피 id는 시드 순서대로 1~19이고 여러 번 초기화해도 같다", async () => {
    await resetDatabase(test.db);
    const first = await test.db.select().from(recipes);
    await insertWeekPlan(test.db, WEEK);
    await resetDatabase(test.db);
    const second = await test.db.select().from(recipes);

    expect(first.map((recipe) => recipe.id)).toEqual(
      Array.from({ length: 19 }, (_, index) => index + 1),
    );
    expect(
      second.map((recipe) => [recipe.id, recipe.meal, recipe.name]),
    ).toEqual(first.map((recipe) => [recipe.id, recipe.meal, recipe.name]));
  });

  it("초기화한 뒤에도 표시가 남아 있어 다시 초기화할 수 있다", async () => {
    await resetDatabase(test.db);
    expect(await hasE2eMarker(test.db)).toBe(true);
  });

  it("비우는 대상은 db/schema.ts의 테이블 전부다 (B-02의 7개와 v2의 평가 표·AI 잠금 실패 기록)", () => {
    expect(listAppTableNames().sort()).toEqual([
      "account",
      "ai_usage",
      "app_state",
      "assistant_logs",
      "body_profiles",
      "consent_records",
      "conversation_turns",
      "conversations",
      "deleted_accounts",
      "deleted_weight_dates",
      "ingredient_coupang_products",
      "ingredients",
      "meal_ratings",
      "personal_data_erasures",
      "plan_items",
      "rate_limit",
      "recipe_idempotency_keys",
      "recipe_ingredients",
      "recipes",
      "remembered_meals",
      "session",
      "settings",
      "shopping_checks",
      "user",
      "verification",
      "weekly_plans",
      "weight_records",
    ]);
  });
});

describe("v3: 초기화하면 승인된 고정 계정이 하나 있고 전환 뒤 모드다", () => {
  beforeEach(async () => {
    const client = new PGlite();
    const db = drizzle(client, { schema });
    test = { client, db, close: () => client.close() };
    await createE2eMarker(db);
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  }, MIGRATED_DATABASE_TIMEOUT_MS);

  it("계정은 고정 이메일 하나이고 승인됨·관리자·AI 켜짐이며, 시드와 식단의 주인이다", async () => {
    const { userId } = await resetDatabase(test.db);
    await insertWeekPlan(test.db, WEEK);

    const users = await test.db.select().from(schema.authUsers);
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({
      id: userId,
      email: E2E_ACCOUNT.email,
      status: "approved",
      role: "admin",
      aiEnabled: true,
      autoCartEnabled: true,
    });
    expect(await e2eAccountId(test.db)).toBe(userId);
    // AI 첫 사용 동의가 있다 (B3-13): 앱 E2E가 동의 화면 없이 AI를 쓴다
    expect(await test.db.select().from(schema.consentRecords)).toMatchObject([
      { userId, kind: "ai" },
    ]);
    const owners = new Set(
      [
        ...(await test.db.select().from(recipes)),
        ...(await test.db.select().from(ingredients)),
        ...(await test.db.select().from(settings)),
        ...(await test.db.select().from(weeklyPlans)),
      ].map((row) => row.userId),
    );
    expect(owners).toEqual(new Set([userId]));
    const [state] = await test.db.select().from(schema.appState);
    expect(state?.multiUserSince).not.toBeNull();
    // 가입이 만든 세션은 남기지 않는다
    expect(await test.db.select().from(schema.authSessions)).toEqual([]);
  });

  it("고정 이메일·비밀번호로 로그인된다 (비밀번호 해시는 로그인 라이브러리가 만든다)", async () => {
    const { userId } = await resetDatabase(test.db);
    const auth = createAuth({
      db: test.db,
      secret: "another-server-secret-0123456789abcdef",
      baseURL: E2E_AUTH_BASE_URL,
    });
    const response = await auth.handler(
      new Request(`${E2E_AUTH_BASE_URL}/api/auth/sign-in/email`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: E2E_AUTH_BASE_URL,
          "x-forwarded-for": "127.0.0.2",
        },
        body: JSON.stringify({
          email: E2E_ACCOUNT.email,
          password: E2E_ACCOUNT.password,
        }),
      }),
    );
    expect(response.status).toBe(200);
    expect((await response.json()).user.id).toBe(userId);
  });

  it("앱 Maestro 준비(e2e/app-prepare/)와 sign-in.yaml: 준비한 식단·설정·기억이 고정 계정의 것이고, 앱의 이메일 로그인(expo-origin, 3100 서버)이 그 계정 세션을 준다", async () => {
    const { userId } = await resetDatabase(test.db);
    // e2e/app-prepare/*.ts와 같은 길: 주인을 적지 않은 식단, e2eAccountId의 설정, userId를 적은 기억
    await insertWeekPlan(test.db, WEEK);
    await updateSettings(test.db, await e2eAccountId(test.db), {
      dailyProteinG: 200,
    });
    await test.db.insert(schema.rememberedMeals).values({
      userId,
      date: "2026-12-09",
      slot: "dinner",
      weekStart: "2026-12-07",
      kind: "eat_out",
    });
    const [plan] = await test.db.select().from(weeklyPlans);
    expect(plan?.userId).toBe(userId);
    const [setting] = await test.db.select().from(settings);
    expect(setting).toMatchObject({ userId, dailyProteinG: 200 });

    // mobile/scripts/maestro.sh가 띄우는 서버와 같은 주소·서명 키(db/e2e/server-env.ts), 앱처럼 Origin 대신 expo-origin을 싣는다
    const serverEnv = readE2eServerEnv();
    const base = serverEnv.BETTER_AUTH_URL;
    const auth = createAuth({
      db: test.db,
      secret: serverEnv.BETTER_AUTH_SECRET,
      baseURL: base,
    });
    const signedIn = await auth.handler(
      new Request(`${base}/api/auth/sign-in/email`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "expo-origin": "jipbap://",
          "x-forwarded-for": "127.0.0.3",
        },
        body: JSON.stringify({
          email: E2E_ACCOUNT.email,
          password: E2E_ACCOUNT.password,
        }),
      }),
    );
    expect(signedIn.status).toBe(200);
    const cookie = (
      signedIn.headers
        .getSetCookie()
        .find((each) => each.includes("session_token")) ?? ""
    ).split(";")[0];
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: cookie ?? "" }),
    });
    expect(session?.user.id).toBe(userId);
    // 입구의 비밀번호 바꾸기 단계(B3-19)에 걸리지 않는다
    expect(session?.user.mustChangePassword).toBe(false);
    expect(session?.user.status).toBe("approved");
  });

  it("두 번 초기화해도 계정은 하나다", async () => {
    await resetDatabase(test.db);
    await resetDatabase(test.db);
    expect(await test.db.select().from(schema.authUsers)).toHaveLength(1);
  });
});
