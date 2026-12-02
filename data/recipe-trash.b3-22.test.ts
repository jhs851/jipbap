import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  ingredientCoupangProducts,
  ingredients,
  mealRatings,
  planItems,
  recipeIngredients,
  recipes,
  weeklyPlans,
} from "../db/schema.ts";
import { seedUserDefaults } from "../db/seed/seed-database.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import type { Slot } from "../domain/recipe.ts";
import type { Weekday } from "../domain/settings.ts";
import { saveCoupangProduct } from "./coupang-products.ts";
import {
  getHidePreview,
  getRecipeTrashView,
  purgeRecipe,
  setRecipeHidden,
} from "./recipe-trash.ts";
import { saveSettings } from "./settings.ts";
import { setStapleIngredient } from "./staples.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";

// B3-22 휴지통 완전 삭제와 기준 조합 수 (v3 C-4). 오늘은 2026-12-02(수).
// 휴지통을 비우는 일이 시드 레시피를 지우므로 파일마다 DB를 새로 띄우지 않고, 지운 레시피는 테스트마다 다시 만든다(beforeEach).

const SQUID = "오징어볶음 + 밥";
const SHRIMP = "새우 볶음 + 밥";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";
const LAST_WEEK = "2026-11-23";
const NEXT_WEEK = "2026-12-07";

/** 오징어볶음과 새우 볶음이 없는 한 주. */
const WEEK: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", BANANA_2, "닭가슴살 스테이크 + 밥"],
};

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  // 앞 테스트가 완전 삭제한 시드 레시피를 다시 넣는다 (없는 것만 넣는 시드)
  await seedUserDefaults(test.db, TEST_OWNER);
  await restoreSeededState(test);
  await test.db
    .delete(ingredientCoupangProducts)
    .where(eq(ingredientCoupangProducts.ingredientId, await squidIngredient()));
});

afterAll(async () => {
  await test.close();
});

async function idOf(slot: Slot, name: string): Promise<number> {
  const [row] = await test.db
    .select({ id: recipes.id })
    .from(recipes)
    .where(
      and(
        eq(recipes.userId, TEST_OWNER),
        inArray(recipes.meal, [
          slot,
          slot === "snack" ? "snack" : "lunch_dinner",
        ]),
        eq(recipes.name, name),
      ),
    );
  if (row === undefined) throw new Error(`없는 레시피: ${slot} ${name}`);
  return row.id;
}

async function squidIngredient(): Promise<number> {
  const [row] = await test.db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(
      and(
        eq(ingredients.userId, TEST_OWNER),
        eq(ingredients.name, "손질 오징어"),
      ),
    );
  if (row === undefined) throw new Error("손질 오징어가 없다");
  return row.id;
}

async function hide(recipeId: number): Promise<void> {
  expect(
    await setRecipeHidden(TEST_OWNER, { recipeId, hidden: true }, test.db),
  ).toEqual({ ok: true, hidden: true });
}

async function purge(recipeId: number) {
  return purgeRecipe(TEST_OWNER, { recipeId }, test.db);
}

async function exists(recipeId: number): Promise<boolean> {
  const rows = await test.db
    .select({ id: recipes.id })
    .from(recipes)
    .where(eq(recipes.id, recipeId));
  return rows.length === 1;
}

async function canPurgeOf(recipeId: number): Promise<boolean | undefined> {
  return (await getRecipeTrashView(TEST_OWNER, test.db)).recipes.find(
    (recipe) => recipe.id === recipeId,
  )?.canPurge;
}

describe("B3-22 1번: 쓰인 적 없는 숨긴 레시피의 완전 삭제", () => {
  it("레시피와 그 재료 줄이 지워지고, 재료·쿠팡 상품 저장·상시 재고는 남는다", async () => {
    const squid = await idOf("lunch", SQUID);
    const squidIngredientId = await squidIngredient();
    expect(
      await saveCoupangProduct(
        TEST_OWNER,
        {
          ingredientId: squidIngredientId,
          url: "https://www.coupang.com/vp/products/123",
          unitAmount: 500,
        },
        test.db,
      ),
    ).toMatchObject({ ok: true });
    expect(
      await setStapleIngredient(
        TEST_OWNER,
        { ingredientId: squidIngredientId, isStaple: true },
        test.db,
      ),
    ).toEqual({ ok: true, isStaple: true });
    await hide(squid);
    expect(await canPurgeOf(squid)).toBe(true);

    expect(await purge(squid)).toEqual({ ok: true });

    expect(await exists(squid)).toBe(false);
    expect(
      await test.db
        .select()
        .from(recipeIngredients)
        .where(eq(recipeIngredients.recipeId, squid)),
    ).toEqual([]);
    const [ingredient] = await test.db
      .select({ isStaple: ingredients.isStaple })
      .from(ingredients)
      .where(eq(ingredients.id, squidIngredientId));
    expect(ingredient).toEqual({ isStaple: true });
    expect(
      await test.db
        .select({ url: ingredientCoupangProducts.url })
        .from(ingredientCoupangProducts)
        .where(eq(ingredientCoupangProducts.ingredientId, squidIngredientId)),
    ).toEqual([{ url: "https://www.coupang.com/vp/products/123" }]);
    expect((await getRecipeTrashView(TEST_OWNER, test.db)).recipes).toEqual([]);
  });

  it("이미 지운 레시피를 다시 지우면 not_found다", async () => {
    const squid = await idOf("lunch", SQUID);
    await hide(squid);
    await purge(squid);

    expect(await purge(squid)).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("B3-22 2번: 쓰인 적 있는 숨긴 레시피는 지우지 않는다", () => {
  it("(가) 지난 주 칸 하나만 가리킴", async () => {
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: LAST_WEEK,
      status: "confirmed",
      days: { ...WEEK, wed: [SQUID, BANANA_2, "연어 구이 + 밥"] },
    });
    const squid = await idOf("lunch", SQUID);
    await hide(squid);
    expect(await canPurgeOf(squid)).toBe(false);

    expect(await purge(squid)).toEqual({ ok: false, reason: "recipe_in_use" });
    expect(await exists(squid)).toBe(true);
  });

  it("(나) 미래 주 칸 하나만 가리킴", async () => {
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: NEXT_WEEK,
      days: { ...WEEK, fri: [SQUID, APPLE_2, "소고기 등심 + 밥"] },
    });
    const squid = await idOf("lunch", SQUID);
    await hide(squid);
    expect(await canPurgeOf(squid)).toBe(false);

    expect(await purge(squid)).toEqual({ ok: false, reason: "recipe_in_use" });
    expect(await exists(squid)).toBe(true);
  });

  it("(다) 평가 하나만 가리킴 (칸의 레시피는 그 뒤 바뀜)", async () => {
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: LAST_WEEK,
      status: "confirmed",
      days: WEEK,
    });
    const [plan] = await test.db
      .select({ id: weeklyPlans.id })
      .from(weeklyPlans)
      .where(eq(weeklyPlans.weekStart, LAST_WEEK));
    const squid = await idOf("lunch", SQUID);
    // 평가는 그때 칸에 있던 레시피(오징어볶음)를 가리키고, 칸은 지금 다른 레시피다 (domain/meal-rating.ts)
    await test.db.insert(mealRatings).values({
      planId: plan?.id ?? 0,
      date: LAST_WEEK,
      slot: "lunch",
      recipeId: squid,
      rating: "meh",
    });
    expect(
      await test.db
        .select()
        .from(planItems)
        .where(eq(planItems.recipeId, squid)),
    ).toEqual([]);
    await hide(squid);
    expect(await canPurgeOf(squid)).toBe(false);

    expect(await purge(squid)).toEqual({ ok: false, reason: "recipe_in_use" });
    expect(await exists(squid)).toBe(true);
  });

  it("휴지통 목록은 레시피마다 완전 삭제할 수 있는지가 다르게 온다", async () => {
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: NEXT_WEEK,
      days: { ...WEEK, fri: [SQUID, APPLE_2, "소고기 등심 + 밥"] },
    });
    const squid = await idOf("lunch", SQUID);
    const shrimp = await idOf("lunch", SHRIMP);
    await hide(squid);
    await hide(shrimp);

    expect(await canPurgeOf(squid)).toBe(false);
    expect(await canPurgeOf(shrimp)).toBe(true);
  });
});

describe("B3-22 3번: 숨기지 않은 레시피는 완전 삭제할 수 없다", () => {
  it("not_in_trash이고 레시피는 그대로다", async () => {
    const shrimp = await idOf("lunch", SHRIMP);

    expect(await purge(shrimp)).toEqual({
      ok: false,
      reason: "not_in_trash",
    });
    expect(await exists(shrimp)).toBe(true);
  });

  it("없는 번호·숫자가 아닌 번호는 not_found다", async () => {
    expect(await purge(999_999)).toEqual({ ok: false, reason: "not_found" });
    expect(await purgeRecipe(TEST_OWNER, { recipeId: "abc" }, test.db)).toEqual(
      { ok: false, reason: "not_found" },
    );
  });
});

describe("B3-22 4번: 숨기기 전 기준 조합 수", () => {
  it("지금 값과 숨긴 뒤 값이 오고 레시피는 바뀌지 않는다", async () => {
    const squid = await idOf("lunch", SQUID);

    expect(await getHidePreview(TEST_OWNER, squid, test.db)).toEqual({
      current: 141,
      afterHide: 121,
    });
    expect((await getRecipeTrashView(TEST_OWNER, test.db)).recipes).toEqual([]);
  });

  it("0이 되는 경우: 셰이크 2스쿱 둘을 숨긴 뒤 저녁만인 소고기 등심이면 3 → 0", async () => {
    await hide(await idOf("snack", BANANA_2));
    await hide(await idOf("snack", APPLE_2));

    expect(
      await getHidePreview(
        TEST_OWNER,
        await idOf("dinner", "소고기 등심 + 밥"),
        test.db,
      ),
    ).toEqual({ current: 3, afterHide: 0 });
  });

  it("없는 번호는 null (API는 not_found)", async () => {
    expect(await getHidePreview(TEST_OWNER, 999_999, test.db)).toBeNull();
    expect(await getHidePreview(TEST_OWNER, "abc", test.db)).toBeNull();
  });
});

describe("B3-22 6번: 하루 기준을 바꾸면 새 기준으로 센다", () => {
  it("단백질 기준 210 g이면 0 → 0", async () => {
    expect(
      await saveSettings(
        TEST_OWNER,
        {
          dailyKcal: 1800,
          dailyProteinG: 210,
          cheatWeekday: "sun",
          cheatSlot: "lunch",
        },
        test.db,
      ),
    ).toMatchObject({ ok: true });

    expect(
      await getHidePreview(TEST_OWNER, await idOf("lunch", SQUID), test.db),
    ).toEqual({ current: 0, afterHide: 0 });
  });

  it("비활성 레시피는 세지 않는다", async () => {
    await test.db
      .update(recipes)
      .set({ isActive: false })
      .where(and(eq(recipes.userId, TEST_OWNER), eq(recipes.name, BANANA_2)));

    expect(
      await getHidePreview(TEST_OWNER, await idOf("lunch", SQUID), test.db),
    ).toMatchObject({ current: 70 });
  });
});
