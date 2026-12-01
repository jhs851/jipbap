import { PGlite } from "@electric-sql/pglite";
import { count, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
import { seedDatabase } from "../seed/seed-database.ts";
import { SEED_DISLIKED_INGREDIENTS } from "../seed/settings.ts";
import { insertWeekPlan } from "../testing/insert-week-plan.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../testing/test-database.ts";
import {
  assertE2eMarker,
  createE2eMarker,
  hasE2eMarker,
  isEmptyDatabase,
} from "./marker.ts";
import { listAppTableNames, resetDatabase } from "./reset-database.ts";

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
  await seedDatabase(test.db);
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
    name: "직접 추가한 레시피",
    slot: "lunch",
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
      await seedDatabase(db);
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
        id: 1,
        // v3 마이그레이션 A의 주인 칸 (B3-06). 시드 줄은 주인이 없다
        userId: null,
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
      second.map((recipe) => [recipe.id, recipe.slot, recipe.name]),
    ).toEqual(first.map((recipe) => [recipe.id, recipe.slot, recipe.name]));
  });

  it("초기화한 뒤에도 표시가 남아 있어 다시 초기화할 수 있다", async () => {
    await resetDatabase(test.db);
    expect(await hasE2eMarker(test.db)).toBe(true);
  });

  it("비우는 대상은 db/schema.ts의 테이블 전부다 (B-02의 7개와 v2의 평가 표·AI 잠금 실패 기록)", () => {
    expect(listAppTableNames().sort()).toEqual([
      "account",
      "ai_unlock_failures",
      "app_state",
      "ingredient_coupang_products",
      "ingredients",
      "meal_ratings",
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
    ]);
  });
});
