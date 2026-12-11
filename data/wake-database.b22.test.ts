import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ingredients,
  planItems,
  recipeIngredients,
  recipes,
  settings,
  shoppingChecks,
  weeklyPlans,
} from "../db/schema.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { createSeededDatabase } from "./testing/seeded-database.ts";
import { wakeDatabase } from "./wake-database.ts";

// B-22 3번: B-02의 실제 테이블을 읽는 질의가 실행되고, 부르기 전과 뒤의 데이터가 같으며,
// 이 작업을 위해 새로 만든 테이블이 없다. 메모리 DB(PGlite)에 마이그레이션과 시드를 적용해 본다.

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
  // 식단·체크 테이블도 비어 있지 않게 확정 식단 하나와 "집에 있음" 체크 하나를 넣어 둔다.
  const day: DaySpec = [
    "제육볶음 + 밥",
    "셰이크 2스쿱 + 바나나",
    "연어 구이 + 밥",
  ];
  await insertWeekPlan(test.db, {
    weekStart: "2026-11-30",
    status: "confirmed",
    days: {
      mon: day,
      tue: day,
      wed: day,
      thu: day,
      fri: day,
      sat: day,
      sun: day,
    },
  });
  const [plan] = await test.db.select({ id: weeklyPlans.id }).from(weeklyPlans);
  const [onion] = await test.db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(eq(ingredients.name, "양파"));
  if (plan === undefined || onion === undefined) throw new Error("준비 실패");
  await test.db
    .insert(shoppingChecks)
    .values({ planId: plan.id, ingredientId: onion.id, haveAtHome: true });
});

afterAll(async () => {
  await test.close();
});

async function snapshot() {
  const db = test.db;
  return {
    recipes: await db.select().from(recipes).orderBy(recipes.id),
    ingredients: await db.select().from(ingredients).orderBy(ingredients.id),
    recipeIngredients: await db
      .select()
      .from(recipeIngredients)
      .orderBy(recipeIngredients.recipeId, recipeIngredients.ingredientId),
    weeklyPlans: await db.select().from(weeklyPlans).orderBy(weeklyPlans.id),
    planItems: await db.select().from(planItems).orderBy(planItems.id),
    shoppingChecks: await db
      .select()
      .from(shoppingChecks)
      .orderBy(shoppingChecks.planId, shoppingChecks.ingredientId),
    settings: await db.select().from(settings),
  };
}

async function publicTables(): Promise<string[]> {
  const result = await test.db.execute<{ table_name: string }>(
    sql`select table_name from information_schema.tables where table_schema = 'public' order by table_name`,
  );
  return result.rows.map((row) => row.table_name);
}

describe("wakeDatabase", () => {
  it("B-02의 실제 테이블(settings, recipes)을 읽고 그 이름을 돌려준다", async () => {
    expect(await wakeDatabase(test.db)).toEqual({
      tables: ["settings", "recipes"],
    });
  });

  it("부르기 전과 뒤에 모든 테이블의 데이터가 같다", async () => {
    const before = await snapshot();
    expect(before.planItems.length).toBeGreaterThan(0);
    expect(before.shoppingChecks.length).toBeGreaterThan(0);

    await wakeDatabase(test.db);
    await wakeDatabase(test.db);

    expect(await snapshot()).toEqual(before);
  });

  it("이 작업을 위한 테이블이 없다. public의 테이블은 B-02의 7개, v2의 평가 표(B2-13)·AI 잠금 실패 기록(B2-16), v3 계정 표(B3-01)·서버 상태(B3-02)·AI 동의(B3-13)·AI 사용량(B3-14)뿐이다", async () => {
    const before = await publicTables();
    await wakeDatabase(test.db);
    expect(await publicTables()).toEqual(before);
    expect(before).toEqual([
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
