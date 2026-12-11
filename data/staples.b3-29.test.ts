import { and, eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ingredients, recipeIngredients, recipes } from "../db/schema.ts";
import { seedUserDefaults } from "../db/seed/seed-database.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { insertApprovedUser, TEST_OWNER } from "../db/testing/test-owner.ts";
import type { UserId } from "../domain/account.ts";
import type { Weekday } from "../domain/settings.ts";
import { runSettingsAction } from "./assistant/settings-actions.ts";
import {
  addRecipe,
  estimateRecipeFormNutrition,
  getRecipeEditView,
  getRecipeFormIngredients,
  updateRecipe,
} from "./recipes.ts";
import { getShoppingListViewForApp } from "./shopping-list.ts";
import {
  createStapleIngredient,
  getStapleSettingsView,
  setStapleIngredient,
} from "./staples.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";

// B3-29 재료만 만들기와 분량 없는 새 재료 (v3 C-5, Q-T3-4 B). 오늘 2026-12-02(수), 이번 주 11-30.
// 새로 만든 재료는 테스트마다 지운다(beforeEach). 시드 재료·레시피는 restoreSeededState가 되돌린다.

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";
const Y = "user-y-staples" as UserId;
const FIXED = ["김치", "다진마늘", "고추장", "올리브유", "소금·후추"];
const SNACK = "셰이크 2스쿱 + 바나나";
const DAY: DaySpec = ["소고기 안심 + 밥", SNACK, "연어 구이 + 밥"];
const DAYS: Record<Weekday, DaySpec> = {
  mon: DAY,
  tue: DAY,
  wed: DAY,
  thu: DAY,
  fri: DAY,
  sat: DAY,
  sun: ["cheat", SNACK, "연어 구이 + 밥"],
};

let test: TestDatabase;
let seedIngredientIds: Set<number>;

beforeAll(async () => {
  test = await createSeededDatabase();
  await insertApprovedUser(test.db, Y);
  await seedUserDefaults(test.db, Y);
  seedIngredientIds = new Set(
    (await test.db.select({ id: ingredients.id }).from(ingredients)).map(
      (row) => row.id,
    ),
  );
});

beforeEach(async () => {
  // 테스트가 만든 레시피·재료를 지운다 (시드에 없는 것)
  await test.db.delete(recipes).where(eq(recipes.name, "참깨 확인용"));
  for (const row of await test.db
    .select({ id: ingredients.id })
    .from(ingredients)) {
    if (!seedIngredientIds.has(row.id)) {
      await test.db
        .delete(recipeIngredients)
        .where(eq(recipeIngredients.ingredientId, row.id));
      await test.db.delete(ingredients).where(eq(ingredients.id, row.id));
    }
  }
  await restoreSeededState(test);
});

afterAll(async () => {
  await test.close();
});

async function create(
  name: unknown,
  category: unknown = "veg_seasoning",
  userId: UserId = TEST_OWNER,
) {
  return createStapleIngredient(userId, { name, category }, test.db);
}

async function ingredientId(
  name: string,
  userId: UserId = TEST_OWNER,
): Promise<number> {
  const [row] = await test.db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(and(eq(ingredients.userId, userId), eq(ingredients.name, name)));
  if (row === undefined) throw new Error(`없는 재료: ${name}`);
  return row.id;
}

async function stapleNames(userId: UserId = TEST_OWNER) {
  const view = await getStapleSettingsView(userId, test.db);
  return {
    staples: view.staples.map((item) => item.name),
    options: view.options.map((item) => item.name),
  };
}

async function shoppingItem(name: string) {
  const view = await getShoppingListViewForApp(TEST_OWNER, THIS_WEEK, test.db, {
    today: TODAY,
  });
  return view.list?.categories
    .flatMap((group) => group.items)
    .find((item) => item.name === name);
}

/** 레시피 폼 "분량 없음"으로 참깨를 만드는 레시피 (안심 레시피의 재료 + 참깨). */
async function addRecipeWithNoAmountLine(line: Record<string, unknown>) {
  const ansim = await test.db
    .select({ id: recipes.id })
    .from(recipes)
    .where(
      and(
        eq(recipes.userId, TEST_OWNER),
        inArray(recipes.meal, ["lunch", "lunch_dinner"]),
        eq(recipes.name, "소고기 안심 + 밥"),
      ),
    );
  const view = await getRecipeEditView(TEST_OWNER, ansim[0]?.id, test.db);
  return addRecipe(
    TEST_OWNER,
    {
      slot: "lunch",
      name: "참깨 확인용",
      mainProtein: "beef",
      kcal: 650,
      proteinG: 53,
      ingredients: [
        ...(view?.recipe.lines ?? []).map((existing) => ({
          kind: "existing",
          ingredientId: existing.ingredientId,
          amount: existing.amount,
        })),
        {
          kind: "new",
          name: "참깨",
          category: "veg_seasoning",
          unit: "none",
          coupangQuery: null,
          amount: null,
          ...line,
        },
      ],
    },
    test.db,
  );
}

describe("B3-29 1번: 설정에서 새 재료 만들기", () => {
  it("간장은 분량 없는 재료로 생겨 상시 재고에 들어가고, 장보기에 그 주 식단과 상관없이 재고 확인, 레시피 폼 재료 목록에도 나온다", async () => {
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });

    const result = await create("간장");

    expect(result).toEqual({
      ok: true,
      ingredient: {
        id: expect.any(Number),
        name: "간장",
        removable: true,
        noAmount: true,
      },
    });
    const view = await getStapleSettingsView(TEST_OWNER, test.db);
    expect(view.staples.find((item) => item.name === "간장")).toEqual({
      id: await ingredientId("간장"),
      name: "간장",
      removable: true,
      noAmount: true,
    });
    expect(await shoppingItem("간장")).toMatchObject({
      kind: "stock_check",
      unit: null,
      usages: [],
    });
    expect(
      (await getRecipeFormIngredients(TEST_OWNER, test.db)).find(
        (item) => item.name === "간장",
      ),
    ).toMatchObject({
      unit: null,
      noAmount: true,
      category: "veg_seasoning",
      coupangQuery: "간장",
      nutrition: null,
    });
  });
});

describe("B3-29 2번 (경계): 이름과 카테고리", () => {
  it("앞뒤 공백을 뗀 같은 이름은 name_taken이고 새 재료가 생기지 않는다", async () => {
    await create("간장");
    expect(await create(" 간장 ")).toEqual({ ok: false, reason: "name_taken" });
    expect(await create("양파")).toEqual({ ok: false, reason: "name_taken" });
    const names = (
      await test.db
        .select({ name: ingredients.name })
        .from(ingredients)
        .where(eq(ingredients.userId, TEST_OWNER))
    ).filter((row) => row.name === "간장");
    expect(names).toHaveLength(1);
  });

  it.each([
    ["", "required"],
    ["   ", "required"],
    [null, "required"],
    [12, "not_text"],
    ["가".repeat(41), "too_long"],
  ])("이름 %j → %s", async (name, code) => {
    expect(await create(name)).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "name", code }],
    });
  });

  it("40자는 된다 (이모지 하나가 1자)", async () => {
    expect(await create(`${"가".repeat(39)}🧂`)).toMatchObject({ ok: true });
  });

  it("카테고리가 없거나 목록 밖이면 거절이다", async () => {
    expect(await create("간장", null)).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "category", code: "required" }],
    });
    expect(await create("간장", "sauce")).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "category", code: "invalid_choice" }],
    });
  });

  it("다른 사용자 Y에게 간장이 있어도 X는 만들 수 있다", async () => {
    expect(await create("간장", "veg_seasoning", Y)).toMatchObject({
      ok: true,
    });
    expect(await create("간장")).toMatchObject({ ok: true });
  });
});

describe("B3-29 3번: 레시피 저장의 새 재료 줄 단위 분량 없음", () => {
  it("분량 없이 저장되고 그 재료는 상시 재고로 생긴다 (기본 품목은 아니다)", async () => {
    expect(await addRecipeWithNoAmountLine({})).toMatchObject({ ok: true });

    const sesame = await ingredientId("참깨");
    const [row] = await test.db
      .select({
        unit: ingredients.unit,
        isStaple: ingredients.isStaple,
        isFixedStaple: ingredients.isFixedStaple,
        nutritionKcal: ingredients.nutritionKcal,
      })
      .from(ingredients)
      .where(eq(ingredients.id, sesame));
    expect(row).toEqual({
      unit: null,
      isStaple: true,
      isFixedStaple: false,
      nutritionKcal: null,
    });
    const [line] = await test.db
      .select({ amount: recipeIngredients.amount })
      .from(recipeIngredients)
      .where(eq(recipeIngredients.ingredientId, sesame));
    expect(line).toEqual({ amount: null });
  });

  it("분량을 함께 보내면 그 줄의 분량이 not_allowed로 거절된다 (아무것도 저장하지 않는다)", async () => {
    const result = await addRecipeWithNoAmountLine({ amount: 5 });
    expect(result).toMatchObject({
      ok: false,
      reason: "invalid_input",
      lineErrors: [{ field: "amount", code: "not_allowed" }],
    });
    await expect(ingredientId("참깨")).rejects.toThrow();
  });

  it("영양 값을 함께 보내면 버린다 (분량 없는 재료는 영양 계산에 쓰이지 않는다, 10번)", async () => {
    expect(
      await addRecipeWithNoAmountLine({
        nutrition: { kcal: 573, proteinG: 18, carbG: 23, fatG: 50 },
        nutritionSource: "직접 입력",
      }),
    ).toMatchObject({ ok: true });
    const [row] = await test.db
      .select({ kcal: ingredients.nutritionKcal })
      .from(ingredients)
      .where(eq(ingredients.id, await ingredientId("참깨")));
    expect(row).toEqual({ kcal: null });
  });

  it("새 재료 이름이 40자를 넘으면 too_long이다", async () => {
    expect(
      await addRecipeWithNoAmountLine({ name: "가".repeat(41) }),
    ).toMatchObject({
      ok: false,
      lineErrors: [{ field: "newName", code: "too_long" }],
    });
  });
});

describe("B3-29 4·6번: 사용자가 만든 분량 없는 재료는 상시 재고에서 빼고 다시 넣을 수 있다", () => {
  it("설정에서 만든 맛술과 레시피 폼에서 만든 참깨를 각각 뺀다. 빼기 전에는 해제할 수 있는 쪽, 뺀 뒤에는 추가할 수 있는 쪽에 분량 없음으로 온다", async () => {
    await create("맛술");
    await addRecipeWithNoAmountLine({});
    const before = await getStapleSettingsView(TEST_OWNER, test.db);
    for (const name of ["맛술", "참깨"]) {
      expect(before.staples.find((item) => item.name === name)).toMatchObject({
        removable: true,
        noAmount: true,
      });
    }

    for (const name of ["맛술", "참깨"]) {
      expect(
        await setStapleIngredient(
          TEST_OWNER,
          { ingredientId: await ingredientId(name), isStaple: false },
          test.db,
        ),
      ).toEqual({ ok: true, isStaple: false });
    }

    const after = await getStapleSettingsView(TEST_OWNER, test.db);
    expect(after.staples.map((item) => item.name)).not.toContain("맛술");
    expect(after.options.find((item) => item.name === "맛술")).toEqual({
      id: await ingredientId("맛술"),
      name: "맛술",
      noAmount: true,
    });
    expect(after.options.find((item) => item.name === "참깨")).toMatchObject({
      noAmount: true,
    });
    // 분량 있는 재료는 noAmount false
    expect(after.options.find((item) => item.name === "양파")).toMatchObject({
      noAmount: false,
    });
  });

  it("빼고 넣기를 되풀이해도 재료는 하나이고, 그 재료를 쓰는 레시피 줄은 그대로다. 다시 넣으면 장보기에 재고 확인이다", async () => {
    await addRecipeWithNoAmountLine({});
    const sesame = await ingredientId("참깨");
    const linesBefore = await test.db
      .select()
      .from(recipeIngredients)
      .where(eq(recipeIngredients.ingredientId, sesame));
    for (const isStaple of [false, true, false, true]) {
      expect(
        await setStapleIngredient(
          TEST_OWNER,
          { ingredientId: sesame, isStaple },
          test.db,
        ),
      ).toEqual({ ok: true, isStaple });
    }

    expect(
      (await stapleNames()).staples.filter((name) => name === "참깨"),
    ).toHaveLength(1);
    expect(
      await test.db
        .select()
        .from(recipeIngredients)
        .where(eq(recipeIngredients.ingredientId, sesame)),
    ).toEqual(linesBefore);
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    expect(await shoppingItem("참깨")).toMatchObject({ kind: "stock_check" });
  });
});

describe("B3-29 뒤: 레시피 폼 재료 목록의 isStaple (fe 요청: 뺀 분량 없는 재료를 상시 재고로 잘못 보이지 않게)", () => {
  async function formItem(name: string, userId: UserId = TEST_OWNER) {
    const list = await getRecipeFormIngredients(userId, test.db);
    return list.find((item) => item.name === name);
  }

  it("기본 품목 5개는 noAmount·isStaple 모두 true, 상시 재고가 아닌 양파는 둘 다 false다", async () => {
    for (const name of FIXED) {
      expect(await formItem(name)).toMatchObject({
        noAmount: true,
        isStaple: true,
      });
    }
    expect(await formItem("양파")).toMatchObject({
      noAmount: false,
      isStaple: false,
    });
  });

  it("맛술을 상시 재고에서 빼면 noAmount true·isStaple false, 다시 넣으면 isStaple true다. 수정 폼의 재료 목록도 같다", async () => {
    await create("맛술");
    const id = await ingredientId("맛술");
    expect(await formItem("맛술")).toMatchObject({
      noAmount: true,
      isStaple: true,
    });

    await setStapleIngredient(
      TEST_OWNER,
      { ingredientId: id, isStaple: false },
      test.db,
    );
    expect(await formItem("맛술")).toMatchObject({
      noAmount: true,
      isStaple: false,
    });
    const [anyRecipe] = await test.db
      .select({ id: recipes.id })
      .from(recipes)
      .where(eq(recipes.userId, TEST_OWNER))
      .limit(1);
    const edit = await getRecipeEditView(TEST_OWNER, anyRecipe?.id, test.db);
    expect(
      edit?.ingredients.find((item) => item.name === "맛술"),
    ).toMatchObject({ noAmount: true, isStaple: false });

    await setStapleIngredient(
      TEST_OWNER,
      { ingredientId: id, isStaple: true },
      test.db,
    );
    expect(await formItem("맛술")).toMatchObject({ isStaple: true });
  });

  it("분량 있는 재료를 상시 재고에 넣으면 isStaple true, noAmount는 false 그대로다. 다른 사용자 Y의 같은 재료는 그대로다", async () => {
    await setStapleIngredient(
      TEST_OWNER,
      { ingredientId: await ingredientId("양파"), isStaple: true },
      test.db,
    );
    expect(await formItem("양파")).toMatchObject({
      noAmount: false,
      isStaple: true,
    });
    expect(await formItem("양파", Y)).toMatchObject({ isStaple: false });
  });
});

describe("B3-29 5번 (경계): 기본 품목 5개는 지금처럼 뺄 수 없다", () => {
  it.each([
    ["테스트 계정(심바 계정을 흉내 낸 시드)", TEST_OWNER],
    ["승인 때 복사받은 사용자", Y],
  ])(
    "%s: 해제는 not_removable, 카드의 맨 앞에 해제할 수 없는 쪽으로 온다",
    async (_label, userId) => {
      for (const name of FIXED) {
        expect(
          await setStapleIngredient(
            userId,
            { ingredientId: await ingredientId(name, userId), isStaple: false },
            test.db,
          ),
        ).toEqual({ ok: false, reason: "not_removable" });
      }
      const view = await getStapleSettingsView(userId, test.db);
      expect(view.staples.slice(0, 5)).toEqual(
        await Promise.all(
          FIXED.map(async (name) => ({
            id: await ingredientId(name, userId),
            name,
            removable: false,
            noAmount: true,
          })),
        ),
      );
    },
  );
});

describe("B3-29 7번: 상시 재고가 아닌 맛술을 레시피의 기존 재료 줄로 넣어도 상시 재고로 되돌리지 않는다", () => {
  it("분량 없이 저장되고 맛술은 상시 재고가 아닌 그대로다", async () => {
    await create("맛술");
    const mirin = await ingredientId("맛술");
    await setStapleIngredient(
      TEST_OWNER,
      { ingredientId: mirin, isStaple: false },
      test.db,
    );
    const ansim = await test.db
      .select({ id: recipes.id })
      .from(recipes)
      .where(
        and(
          eq(recipes.userId, TEST_OWNER),
          eq(recipes.name, "소고기 안심 + 밥"),
          inArray(recipes.meal, ["lunch", "lunch_dinner"]),
        ),
      );
    const view = await getRecipeEditView(TEST_OWNER, ansim[0]?.id, test.db);

    const saved = await updateRecipe(
      TEST_OWNER,
      {
        ...view?.recipe,
        recipeId: view?.recipe.id,
        ingredients: [
          ...(view?.recipe.lines ?? []).map((line) => ({
            kind: "existing",
            ingredientId: line.ingredientId,
            amount: line.amount,
          })),
          { kind: "existing", ingredientId: mirin, amount: null },
        ],
      },
      test.db,
    );

    expect(saved).toMatchObject({ ok: true });
    expect((await stapleNames()).options).toContain("맛술");
  });
});

describe("B3-29 8번: 대화의 상시 재고 넣기·빼기도 같은 규칙", () => {
  it("맛술 빼기·넣기는 적용되고, 김치 빼기는 not_removable이다", async () => {
    await create("맛술");
    const mirin = await ingredientId("맛술");
    const run = (ingredientId: number, isStaple: boolean) =>
      test.db.transaction((tx) =>
        runSettingsAction(tx, TEST_OWNER, {
          type: "set_staple",
          ingredientId,
          isStaple,
        }),
      );

    expect(await run(mirin, false)).toEqual({ ok: true, isStaple: false });
    expect((await stapleNames()).options).toContain("맛술");
    expect(await run(mirin, true)).toEqual({ ok: true, isStaple: true });
    expect((await stapleNames()).staples).toContain("맛술");
    expect(await run(await ingredientId("김치"), false)).toEqual({
      ok: false,
      reason: "not_removable",
    });
  });
});

describe("B3-29 10번: 분량 없는 새 재료의 영양 값은 계산에 쓰이지 않는다", () => {
  it("재료로 계산: 기존 줄 간장, 새 줄 분량 없음 모두 분량이 없어 뺀 재료로 온다", async () => {
    await create("간장");
    expect(
      await estimateRecipeFormNutrition(
        TEST_OWNER,
        {
          ingredients: [
            {
              kind: "existing",
              ingredientId: await ingredientId("간장"),
              amount: null,
            },
            {
              kind: "new",
              name: "참깨",
              unit: "none",
              amount: null,
              nutrition: { kcal: 573, proteinG: 18, carbG: 23, fatG: 50 },
            },
          ],
        },
        test.db,
      ),
    ).toEqual({
      ok: true,
      estimate: {
        kcal: 0,
        proteinG: 0,
        carbG: 0,
        fatG: 0,
        noAmountIngredients: ["간장", "참깨"],
        blankAmountIngredients: [],
        noNutritionIngredients: [],
        perMeal: { kcal: 0, proteinG: 0, carbG: 0, fatG: 0 },
      },
    });
  });
});

describe("B3-29 11번: 다른 사용자", () => {
  it("Y는 X의 새 재료를 보지 못하고 넣거나 뺄 수 없다", async () => {
    await create("간장");
    const xSoy = await ingredientId("간장");

    expect((await stapleNames(Y)).staples).not.toContain("간장");
    expect(
      await setStapleIngredient(
        Y,
        { ingredientId: xSoy, isStaple: false },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "unknown_ingredient" });
    expect((await stapleNames()).staples).toContain("간장");
  });
});
