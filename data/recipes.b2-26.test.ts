import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ingredients, recipes, settings, weeklyPlans } from "../db/schema.ts";
import { seedDatabase } from "../db/seed/seed-database.ts";
import { SEED_SETTINGS } from "../db/seed/settings.ts";
import { insertWeekPlan } from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { claimOwnerlessRows, TEST_OWNER } from "../db/testing/test-owner.ts";
import {
  getRecipeEditView,
  getRecipeFormIngredients,
  updateRecipe,
} from "./recipes.ts";
import { getShoppingListViewForApp } from "./shopping-list.ts";
import { createSeededDatabase } from "./testing/seeded-database.ts";
import { getWeekPlanView, regenerateWeekPlan } from "./week-plan.ts";

// B2-26 재료 영양 칸: 기존 재료의 값은 앱에서 바뀌지 않는다(3·6번, Q58 B), 단위 없는 재료는 값을 갖지 않는다(5번),
// 생성·장보기에 쓰이지 않는다(7번). 테스트 준비로 등심에 값을 직접 넣는다 (앱에는 그런 길이 없다).

const SIRLOIN = { kcal: 309, proteinG: 18.6, carbG: 0, fatG: 24.45 };
const SOURCE = "테스트 출처";
const TODAY = "2026-12-02";
const NEXT_WEEK = "2026-12-07";

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await test.db.delete(weeklyPlans);
  await test.db.delete(recipes);
  await test.db.delete(ingredients);
  await seedDatabase(test.db);
  await claimOwnerlessRows(test.db);
  await test.db.update(settings).set(SEED_SETTINGS);
  await test.db
    .update(ingredients)
    .set({
      nutritionKcal: SIRLOIN.kcal,
      nutritionProteinG: SIRLOIN.proteinG,
      nutritionCarbG: SIRLOIN.carbG,
      nutritionFatG: SIRLOIN.fatG,
      nutritionSource: SOURCE,
    })
    .where(eq(ingredients.name, "등심"));
});

afterAll(async () => {
  await test.close();
});

async function sirloin() {
  const found = (await getRecipeFormIngredients(TEST_OWNER, test.db)).find(
    (ingredient) => ingredient.name === "등심",
  );
  if (found === undefined) throw new Error("등심이 있어야 한다");
  return found;
}

async function editSirloinRecipe(
  lineExtra: (ingredientId: number) => Record<string, unknown>,
) {
  const [row] = await test.db
    .select({ id: recipes.id })
    .from(recipes)
    .where(eq(recipes.name, "소고기 등심 + 밥"));
  if (row === undefined) throw new Error("레시피가 있어야 한다");
  const view = await getRecipeEditView(TEST_OWNER, row.id, test.db);
  if (view === null) throw new Error("레시피가 있어야 한다");
  const sirloinId = (await sirloin()).id;
  return updateRecipe(
    TEST_OWNER,
    {
      recipeId: row.id,
      name: view.recipe.name,
      mainProtein: view.recipe.mainProtein,
      kcal: view.recipe.kcal,
      proteinG: view.recipe.proteinG,
      ingredients: view.recipe.lines.map((line) => ({
        kind: "existing",
        ingredientId: line.ingredientId,
        amount: line.amount,
        ...(line.ingredientId === sirloinId ? lineExtra(sirloinId) : {}),
      })),
    },
    test.db,
  );
}

describe("B2-26 3번 (Q58 B): 기존 재료의 영양 값은 앱에서 바뀌지 않는다", () => {
  it("레시피 저장 때 기존 재료 줄에 영양 값을 넣어 보내도 무시하고 나머지는 저장된다", async () => {
    const before = await sirloin();

    const result = await editSirloinRecipe(() => ({
      nutrition: { kcal: 1, proteinG: 1, carbG: 1, fatG: 1 },
      nutritionSource: "바꿈",
    }));

    expect(result.ok).toBe(true);
    expect(await sirloin()).toEqual(before);
  });

  it("검색어를 고치는 길(기존 재료 줄의 coupangQuery)로 영양 값을 함께 보내도 검색어만 바뀐다", async () => {
    const before = await sirloin();

    const result = await editSirloinRecipe(() => ({
      coupangQuery: "소고기 등심 구이용",
      nutrition: { kcal: 1, proteinG: 1, carbG: 1, fatG: 1 },
    }));

    expect(result.ok).toBe(true);
    expect(await sirloin()).toEqual({
      ...before,
      coupangQuery: "소고기 등심 구이용",
    });
  });
});

describe("B2-26 6번: 웹 레시피 폼으로 저장하거나 검색어를 고쳐도 영양 값과 출처가 지워지지 않는다", () => {
  it("v1 모양의 입력(영양 칸 없음)으로 저장해도 등심의 값과 출처가 그대로다", async () => {
    const result = await editSirloinRecipe(() => ({
      coupangQuery: "등심 스테이크용",
    }));

    expect(result.ok).toBe(true);
    expect(await sirloin()).toMatchObject({
      nutrition: { ...SIRLOIN, basis: { amount: 100, unit: "g" } },
      nutritionSource: SOURCE,
      coupangQuery: "등심 스테이크용",
    });
  });
});

describe("B2-26 5번: 단위가 없는 5개는 영양 값을 갖지 않는다", () => {
  it("DB가 단위 없는 재료(김치)에 영양 값을 넣는 것을 막는다. 앱에는 기존 재료 값을 바꾸는 길이 없다", async () => {
    await expect(
      test.db
        .update(ingredients)
        .set({
          nutritionKcal: 10,
          nutritionProteinG: 1,
          nutritionCarbG: 1,
          nutritionFatG: 1,
        })
        .where(eq(ingredients.name, "김치")),
    ).rejects.toThrow();
  });

  it("네 값 중 일부만 넣는 것도 DB가 막는다", async () => {
    await expect(
      test.db
        .update(ingredients)
        .set({ nutritionKcal: null })
        .where(eq(ingredients.name, "등심")),
    ).rejects.toThrow();
  });
});

describe("B2-26 7번: 재료 영양 값은 식단 생성과 장보기에 쓰이지 않는다", () => {
  it("같은 시드로 만든 식단과 그 장보기가 영양 값을 지우기 전과 같다", async () => {
    const make = async () => {
      await regenerateWeekPlan(TEST_OWNER, NEXT_WEEK, test.db, {
        today: TODAY,
        seed: 5,
      });
      const plan = await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, {
        today: TODAY,
      });
      await insertWeekPlan(test.db, {
        weekStart: "2026-12-14",
        status: "confirmed",
        days: Object.fromEntries(
          (plan.plan?.days ?? []).map((day) => [
            day.weekday,
            day.meals.map((meal) => meal.recipe?.name ?? meal.kind),
          ]),
        ) as never,
      });
      return {
        plan: plan.plan,
        shopping: await getShoppingListViewForApp(
          TEST_OWNER,
          "2026-12-14",
          test.db,
          {
            today: TODAY,
          },
        ),
      };
    };
    const withNutrition = await make();
    await test.db.delete(weeklyPlans);
    await test.db.update(ingredients).set({
      nutritionKcal: null,
      nutritionProteinG: null,
      nutritionCarbG: null,
      nutritionFatG: null,
      nutritionSource: null,
    });

    const without = await make();

    expect(without.plan).toEqual(withNutrition.plan);
    expect(without.shopping.list).toEqual(withNutrition.shopping.list);
  });
});
