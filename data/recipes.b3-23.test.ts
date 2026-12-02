import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ingredients, recipes, settings, weeklyPlans } from "../db/schema.ts";
import { seedUserDefaults } from "../db/seed/seed-database.ts";
import { SEED_SETTINGS } from "../db/seed/settings.ts";
import { insertWeekPlan } from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import {
  insertApprovedUser,
  seedTestOwner,
  TEST_OWNER,
} from "../db/testing/test-owner.ts";
import type { UserId } from "../domain/account.ts";
import { generateWeekPlan } from "../domain/generate-week-plan.ts";
import type { RecipeMeal } from "../domain/recipe.ts";
import type { RecipeFormInput } from "../domain/recipe-input.ts";
import { findSwapCandidates } from "../domain/swap-candidates.ts";
import {
  addRecipe,
  getRecipeEditView,
  getRecipeListView,
  updateRecipe,
} from "./recipes.ts";
import { createSeededDatabase } from "./testing/seeded-database.ts";
import { loadRecipePool, loadSavedWeek } from "./week-store.ts";

// B3-23 끼니 여러 개 (레시피 저장 API, 옛 앱 빌드, 수정 뒤 식단) · B3-24 6번 저장 결과의 경고.
// 이번 주는 2026-11-30(월)~12-06(일).

const THIS_WEEK = "2026-11-30";
const Y = "user-y" as UserId;

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
  await insertApprovedUser(test.db, Y);
});

beforeEach(async () => {
  await test.db.delete(weeklyPlans);
  await test.db.delete(recipes);
  await test.db.delete(ingredients);
  await seedTestOwner(test.db);
  await seedUserDefaults(test.db, Y);
  await test.db.update(settings).set(SEED_SETTINGS);
});

afterAll(async () => {
  await test.close();
});

async function ingredientIdOf(owner: UserId, name: string): Promise<number> {
  const [row] = await test.db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(and(eq(ingredients.userId, owner), eq(ingredients.name, name)));
  if (row === undefined) throw new Error(`재료가 없다: ${name}`);
  return row.id;
}

async function recipeNamed(owner: UserId, name: string, meal?: RecipeMeal) {
  const rows = await test.db
    .select({ id: recipes.id, meal: recipes.meal })
    .from(recipes)
    .where(and(eq(recipes.userId, owner), eq(recipes.name, name)));
  const row = rows.find((item) => meal === undefined || item.meal === meal);
  if (row === undefined) throw new Error(`레시피가 없다: ${name}`);
  return row;
}

async function formOf(
  overrides: Partial<RecipeFormInput>,
): Promise<RecipeFormInput> {
  return {
    name: "닭갈비 + 밥",
    mainProtein: "chicken",
    kcal: 700,
    proteinG: 55,
    ingredients: [
      {
        kind: "existing",
        ingredientId: await ingredientIdOf(TEST_OWNER, "닭가슴살"),
        amount: 200,
      },
    ],
    ...overrides,
  };
}

/** 수정 폼에 지금 값을 채운 입력 (앱이 보내는 것과 같다). */
async function editInputOf(recipeId: number) {
  const view = await getRecipeEditView(TEST_OWNER, recipeId, test.db);
  if (view === null) throw new Error("레시피가 없다");
  const { recipe } = view;
  return {
    recipeId,
    name: recipe.name,
    mainProtein: recipe.mainProtein,
    kcal: recipe.kcal,
    proteinG: recipe.proteinG,
    ingredients: recipe.lines.map((line) => ({
      kind: "existing" as const,
      ingredientId: line.ingredientId,
      amount: line.amount,
    })),
  };
}

describe("B3-23 1번: 레시피 저장 API의 끼니", () => {
  it.each([
    [["lunch"], "lunch"],
    [["dinner"], "dinner"],
    [["lunch", "dinner"], "lunch_dinner"],
    [["dinner", "lunch", "dinner"], "lunch_dinner"],
  ] as const)("meals %j로 추가하면 %s로 저장된다", async (meals, meal) => {
    const result = await addRecipe(
      TEST_OWNER,
      await formOf({ meals }),
      test.db,
    );
    expect(result).toMatchObject({ ok: true });
    expect((await recipeNamed(TEST_OWNER, "닭갈비 + 밥")).meal).toBe(meal);
  });

  it.each([
    [[], "required"],
    [null, "required"],
    [["snack", "lunch"], "snack_mixed"],
    [["breakfast"], "invalid_choice"],
    ["lunch", "invalid_choice"],
  ] as const)(
    "meals %j는 거절(%s)되고 아무것도 저장되지 않는다",
    async (meals, code) => {
      const result = await addRecipe(
        TEST_OWNER,
        await formOf({ meals: meals as RecipeFormInput["meals"] }),
        test.db,
      );
      expect(result).toMatchObject({
        ok: false,
        reason: "invalid_input",
        errors: [],
        mealsErrors: [{ field: "meals", code }],
      });
      expect(
        await test.db
          .select({ id: recipes.id })
          .from(recipes)
          .where(eq(recipes.name, "닭갈비 + 밥")),
      ).toEqual([]);
    },
  );

  it("간식 레시피는 meals [snack]이고 주 단백질이 없다", async () => {
    const result = await addRecipe(
      TEST_OWNER,
      await formOf({ meals: ["snack"], mainProtein: null, name: "요거트" }),
      test.db,
    );
    expect(result).toMatchObject({ ok: true });
    expect((await recipeNamed(TEST_OWNER, "요거트")).meal).toBe("snack");
  });

  it("수정: 점심·저녁 사이는 바꿀 수 있다 (둘 다 → 점심만 → 저녁만 → 둘 다)", async () => {
    const { id } = await recipeNamed(TEST_OWNER, "제육볶음 + 밥");
    for (const [meals, meal] of [
      [["lunch"], "lunch"],
      [["dinner"], "dinner"],
      [["lunch", "dinner"], "lunch_dinner"],
    ] as const) {
      expect(
        await updateRecipe(
          TEST_OWNER,
          { ...(await editInputOf(id)), meals },
          test.db,
        ),
      ).toMatchObject({ ok: true });
      expect((await recipeNamed(TEST_OWNER, "제육볶음 + 밥")).meal).toBe(meal);
    }
  });

  it("수정: 간식 ↔ 점심·저녁 바꾸기는 slot_locked이고 아무것도 바뀌지 않는다 (v1 L2)", async () => {
    const jeyuk = await recipeNamed(TEST_OWNER, "제육볶음 + 밥");
    expect(
      await updateRecipe(
        TEST_OWNER,
        { ...(await editInputOf(jeyuk.id)), meals: ["snack"], name: "바꿈" },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "slot_locked" });
    const shake = await recipeNamed(TEST_OWNER, "셰이크 2스쿱 + 바나나");
    expect(
      await updateRecipe(
        TEST_OWNER,
        { ...(await editInputOf(shake.id)), meals: ["lunch"], name: "바꿈" },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "slot_locked" });
    expect((await recipeNamed(TEST_OWNER, "제육볶음 + 밥")).meal).toBe(
      "lunch_dinner",
    );
  });

  it("수정에서 meals를 생략하면 지금 끼니 그대로다", async () => {
    const { id } = await recipeNamed(TEST_OWNER, "제육볶음 + 밥");
    expect(
      await updateRecipe(
        TEST_OWNER,
        { ...(await editInputOf(id)), kcal: 710 },
        test.db,
      ),
    ).toMatchObject({ ok: true });
    expect((await recipeNamed(TEST_OWNER, "제육볶음 + 밥")).meal).toBe(
      "lunch_dinner",
    );
  });

  it("수정에서 meals를 비우면 mealsErrors(required)로 거절된다", async () => {
    const { id } = await recipeNamed(TEST_OWNER, "제육볶음 + 밥");
    expect(
      await updateRecipe(
        TEST_OWNER,
        { ...(await editInputOf(id)), meals: [] },
        test.db,
      ),
    ).toMatchObject({
      ok: false,
      reason: "invalid_input",
      mealsErrors: [{ field: "meals", code: "required" }],
    });
  });
});

describe("B3-23 7번: 옛 TestFlight 빌드 (끼니를 하나만 아는 앱)", () => {
  it("목록: 옛 묶음 groups에 둘 다인 레시피가 점심·저녁 묶음 모두에 그 묶음의 slot으로 들고, 새 묶음 sections에는 한 번만 든다", async () => {
    const view = await getRecipeListView(TEST_OWNER, test.db);
    const group = (slot: string) =>
      view.groups.find((item) => item.slot === slot);
    const inLunch = group("lunch")?.recipes.find(
      (recipe) => recipe.name === "연어 구이 + 밥",
    );
    const inDinner = group("dinner")?.recipes.find(
      (recipe) => recipe.name === "연어 구이 + 밥",
    );
    expect(inLunch).toMatchObject({
      slot: "lunch",
      meals: ["lunch", "dinner"],
    });
    expect(inDinner).toMatchObject({
      slot: "dinner",
      meals: ["lunch", "dinner"],
    });
    expect(inLunch?.id).toBe(inDinner?.id);
    // 옛 묶음: 점심 12(점심만 3 + 둘 다 9), 저녁 12, 간식 4
    expect(view.groups.map((item) => item.totalCount)).toEqual([12, 12, 4]);

    const main = view.sections?.find((item) => item.section === "main");
    expect(
      main?.recipes.filter((recipe) => recipe.name === "연어 구이 + 밥"),
    ).toHaveLength(1);
    expect(view.sections?.map((item) => item.totalCount)).toEqual([15, 4]);
  });

  it("한 개 읽기: 둘 다인 레시피의 slot은 lunch, meals는 둘 다다", async () => {
    const { id } = await recipeNamed(TEST_OWNER, "연어 구이 + 밥");
    const view = await getRecipeEditView(TEST_OWNER, id, test.db);
    expect(view?.recipe).toMatchObject({
      slot: "lunch",
      meals: ["lunch", "dinner"],
    });
  });

  it("옛 앱이 둘 다인 레시피를 slot lunch(또는 dinner)로 수정 저장해도 둘 다로 남는다", async () => {
    const { id } = await recipeNamed(TEST_OWNER, "연어 구이 + 밥");
    for (const slot of ["lunch", "dinner"]) {
      expect(
        await updateRecipe(
          TEST_OWNER,
          { ...(await editInputOf(id)), slot, kcal: 735 },
          test.db,
        ),
      ).toMatchObject({ ok: true });
      expect((await recipeNamed(TEST_OWNER, "연어 구이 + 밥")).meal).toBe(
        "lunch_dinner",
      );
    }
  });

  it("옛 앱이 끼니 하나인 레시피의 다른 끼니나 간식을 slot으로 보내면 지금처럼 slot_locked다", async () => {
    const lunchOnly = await recipeNamed(
      TEST_OWNER,
      "소고기 등심 + 밥",
      "lunch",
    );
    expect(
      await updateRecipe(
        TEST_OWNER,
        { ...(await editInputOf(lunchOnly.id)), slot: "dinner" },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "slot_locked" });
    const both = await recipeNamed(TEST_OWNER, "연어 구이 + 밥");
    expect(
      await updateRecipe(
        TEST_OWNER,
        { ...(await editInputOf(both.id)), slot: "snack" },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "slot_locked" });
  });

  it("옛 앱이 새 레시피를 slot으로 추가하면 그 끼니만인 레시피다. 잘못된 slot의 오류는 지금처럼 errors의 slot이다", async () => {
    expect(
      await addRecipe(TEST_OWNER, await formOf({ slot: "dinner" }), test.db),
    ).toMatchObject({ ok: true });
    expect((await recipeNamed(TEST_OWNER, "닭갈비 + 밥")).meal).toBe("dinner");
    expect(
      await addRecipe(
        TEST_OWNER,
        await formOf({ slot: "breakfast", name: "다른 이름" }),
        test.db,
      ),
    ).toMatchObject({
      ok: false,
      errors: [{ field: "slot", code: "invalid_choice" }],
      mealsErrors: [],
    });
  });
});

describe("B3-23 8번: 둘 다 → 점심만으로 줄여도 이미 들어간 칸은 그대로, 다음 생성부터 저녁 후보가 아니다", () => {
  it("이번 주 수요일 저녁의 연어 구이는 남고, 생성(시드 1~30)과 저녁 교체 후보에는 연어 구이가 저녁에 오지 않는다", async () => {
    const day = [
      "제육볶음 + 밥",
      "셰이크 2스쿱 + 바나나",
      "연어 구이 + 밥",
    ] as const;
    const pairs = [
      "소고기 등심 + 밥",
      "셰이크 1스쿱 + 바나나",
      "돼지 목살 구이 + 밥",
    ] as const;
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: THIS_WEEK,
      days: {
        mon: pairs,
        tue: day,
        wed: pairs,
        thu: day,
        fri: pairs,
        sat: day,
        sun: ["cheat", "셰이크 2스쿱 + 사과", "대구 구이 + 밥"],
      },
    });
    const salmon = await recipeNamed(TEST_OWNER, "연어 구이 + 밥");
    expect(
      await updateRecipe(
        TEST_OWNER,
        { ...(await editInputOf(salmon.id)), meals: ["lunch"] },
        test.db,
      ),
    ).toMatchObject({ ok: true });

    const saved = await loadSavedWeek(test.db, TEST_OWNER, THIS_WEEK);
    if (saved === null) throw new Error("식단이 없다");
    expect(
      saved.plan.items.find(
        (item) => item.date === "2026-12-03" && item.slot === "dinner",
      ),
    ).toMatchObject({ kind: "recipe", recipeId: salmon.id });

    const pool = await loadRecipePool(test.db, TEST_OWNER);
    for (let seed = 1; seed <= 30; seed++) {
      const result = generateWeekPlan({
        weekStart: "2026-12-07",
        recipes: pool,
        settings: { ...SEED_SETTINGS, cheatWeekday: "sun", cheatSlot: "lunch" },
        fixedMeals: [],
        boundary: { previousSundayMenuNames: [], nextMondayMenuNames: [] },
        seed,
      });
      if (!result.ok) throw new Error(result.reason);
      expect(
        result.plan.items.some(
          (item) =>
            item.slot === "dinner" &&
            item.kind === "recipe" &&
            item.recipeId === salmon.id,
        ),
      ).toBe(false);
    }

    const found = findSwapCandidates({
      plan: saved.plan,
      target: { date: "2026-12-01", slot: "dinner" },
      recipes: pool,
      standard: { dailyKcal: 1800, dailyProteinG: 165 },
      boundary: { previousSundayMenuNames: [], nextMondayMenuNames: [] },
    });
    if (!found.ok) throw new Error("거절");
    expect(
      found.candidates.map((candidate) => candidate.recipeId),
    ).not.toContain(salmon.id);
  });
});

describe("B3-24 6번: 저장 결과의 목표 범위 경고는 끼니마다", () => {
  it("둘 다·칼로리 760·단백질 50이면 저녁 칼로리 높음 하나만 온다", async () => {
    const result = await addRecipe(
      TEST_OWNER,
      await formOf({ meals: ["lunch", "dinner"], kcal: 760, proteinG: 50 }),
      test.db,
    );
    expect(result).toEqual({
      ok: true,
      recipeId: expect.any(Number),
      warnings: [
        {
          field: "kcal",
          direction: "high",
          slot: "dinner",
          min: 625,
          max: 755,
        },
      ],
    });
  });
});

describe("B3-23 10번: 다른 사용자의 레시피 끼니는 바꿀 수 없다", () => {
  it("Y의 세션으로 X의 레시피를 meals로 수정하면 not_found이고 X의 레시피는 그대로다", async () => {
    const { id } = await recipeNamed(TEST_OWNER, "제육볶음 + 밥");
    const input = await editInputOf(id);
    expect(
      await updateRecipe(Y, { ...input, meals: ["dinner"] }, test.db),
    ).toEqual({ ok: false, reason: "not_found" });
    expect((await recipeNamed(TEST_OWNER, "제육볶음 + 밥")).meal).toBe(
      "lunch_dinner",
    );
  });
});

describe("레시피 목록의 새 묶음 순서 (design-v3 37.3)", () => {
  it("점심·저녁 묶음은 이름 가나다순이고, 이름이 같으면 점심만 → 저녁만 → 점심·저녁 순이다", async () => {
    await addRecipe(
      TEST_OWNER,
      await formOf({ name: "소고기 등심 + 밥", meals: ["lunch", "dinner"] }),
      test.db,
    );
    const view = await getRecipeListView(TEST_OWNER, test.db);
    const main = view.sections?.find((item) => item.section === "main");
    const names = main?.recipes.map((recipe) => recipe.name) ?? [];
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "ko")));
    expect(
      main?.recipes
        .filter((recipe) => recipe.name === "소고기 등심 + 밥")
        .map((recipe) => recipe.meals),
    ).toEqual([["lunch"], ["dinner"], ["lunch", "dinner"]]);
    expect(
      view.sections?.[1]?.recipes.every((recipe) => recipe.slot === "snack"),
    ).toBe(true);
  });
});
