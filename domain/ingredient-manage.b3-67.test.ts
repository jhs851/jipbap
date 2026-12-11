import { describe, expect, it } from "vitest";
import {
  compareIngredientUses,
  lineStateOf,
  type ManagedLine,
  type ManagedRecipe,
  planIngredientDeletion,
  planUnitChange,
  readUnitValue,
  recalculateNutrition,
  toIngredientRecipeUse,
} from "./ingredient-manage.ts";

// 묶음 바 C-9 재료 관리의 순수 함수 (B3-67·B3-68, docs/api-v3.md 13장). DB 없이 돈다.
// 재료 값은 시드(db/seed/ingredient-nutrition.ts)와 같다: 목살 100 g당 227 / 17.21 / 0 / 16.36, 현미밥 1개 175 / 3 / 39 / 1.
// 간장은 시험 값 100 g당 53 / 7.9 / 6.1 / 0.1 (화면 명세(v3) 58.3-3 예).

const PORK: ManagedLine = {
  ingredientId: 3,
  name: "목살",
  unit: "g",
  amount: 150,
  previous: null,
  nutrition: { kcal: 227, proteinG: 17.21, carbG: 0, fatG: 16.36 },
};
const RICE: ManagedLine = {
  ingredientId: 13,
  name: "현미밥",
  unit: "개",
  amount: 1,
  previous: null,
  nutrition: { kcal: 175, proteinG: 3, carbG: 39, fatG: 1 },
};
const KIMCHI: ManagedLine = {
  ingredientId: 16,
  name: "김치",
  unit: null,
  amount: null,
  previous: null,
  nutrition: null,
};
const MIRIN: ManagedLine = {
  ingredientId: 30,
  name: "맛술",
  unit: "ml",
  amount: 10,
  previous: null,
  nutrition: null,
};
const SOY_ID = 31;
const soy = (amount: number): ManagedLine => ({
  ingredientId: SOY_ID,
  name: "간장",
  unit: "g",
  amount,
  previous: null,
  nutrition: { kcal: 53, proteinG: 7.9, carbG: 6.1, fatG: 0.1 },
});

function recipe(
  overrides: Partial<ManagedRecipe> &
    Pick<ManagedRecipe, "id" | "name" | "lines">,
): ManagedRecipe {
  return {
    meal: "lunch_dinner",
    mainProtein: "pork",
    twoMeals: false,
    isActive: true,
    inTrash: false,
    kcal: 700,
    proteinG: 45,
    carbG: 60,
    fatG: 25,
    ...overrides,
  };
}

describe("다시 계산 (Q-V3-57 B, ★16·17)", () => {
  it("B3-67 3번 예: 목살 150 g + 김치(단위 없음) + 영양 값 없는 맛술 → 칼로리 341(목살만), 김치·맛술은 0으로 빠진다", () => {
    const plan = planIngredientDeletion(SOY_ID, [
      recipe({
        id: 1,
        name: "목살 간장구이",
        lines: [PORK, KIMCHI, MIRIN, soy(15)],
      }),
    ]);
    expect(plan.blockedBy).toEqual([]);
    expect(plan.keptRecipes).toEqual([]);
    expect(plan.recipes).toEqual([
      {
        id: 1,
        name: "목살 간장구이",
        meals: ["lunch", "dinner"],
        mainProtein: "pork",
        twoMeals: false,
        isActive: true,
        inTrash: false,
        lineBefore: { kind: "amount", amount: 15, unit: "g" },
        lineAfter: null,
        recalculated: true,
        before: { kcal: 700, proteinG: 45, carbG: 60, fatG: 25 },
        // 227 × 1.5 = 340.5 → 341, 17.21 × 1.5 = 25.815 → 26, 0, 16.36 × 1.5 = 24.54 → 25
        after: { kcal: 341, proteinG: 26, carbG: 0, fatG: 25 },
        beforePerMeal: { kcal: 700, proteinG: 45 },
        afterPerMeal: { kcal: 341, proteinG: 26 },
        zeroIngredients: ["김치", "맛술"],
      },
    ]);
  });

  it("3-1번 ★17: 남은 줄로 계산할 수 있는 것이 없으면(칼로리 0) 영양 값을 그대로 두는 레시피로 따로 온다", () => {
    const plan = planIngredientDeletion(SOY_ID, [
      recipe({ id: 2, name: "김치 간장무침", lines: [KIMCHI, soy(10)] }),
    ]);
    expect(plan.recipes).toEqual([]);
    expect(plan.keptRecipes).toHaveLength(1);
    expect(plan.keptRecipes[0]).toMatchObject({
      id: 2,
      recalculated: false,
      before: { kcal: 700, proteinG: 45, carbG: 60, fatG: 25 },
      after: { kcal: 700, proteinG: 45, carbG: 60, fatG: 25 },
      zeroIngredients: ["김치"],
    });
  });

  it("칼로리 경계: 0.4 kcal는 0으로 반올림되어 그대로 두고, 0.5 kcal는 1로 다시 계산한다", () => {
    const tiny = (kcal: number): ManagedLine => ({
      ...MIRIN,
      nutrition: { kcal, proteinG: 0, carbG: 0, fatG: 0 },
      amount: 100,
    });
    expect(recalculateNutrition([tiny(0.4)])).toBeNull();
    expect(recalculateNutrition([tiny(0.5)])).toEqual({
      kcal: 1,
      proteinG: 0,
      carbG: 0,
      fatG: 0,
    });
    expect(recalculateNutrition([])).toBeNull();
  });

  it("두 끼 레시피: 저장 값은 두 끼 몫 그대로, 화면 값(perMeal)은 반이다 (58.4)", () => {
    const plan = planIngredientDeletion(SOY_ID, [
      recipe({
        id: 3,
        name: "목살 두 끼",
        twoMeals: true,
        kcal: 1400,
        proteinG: 100,
        lines: [{ ...PORK, amount: 300 }, soy(20)],
      }),
    ]);
    expect(plan.recipes[0]).toMatchObject({
      twoMeals: true,
      // 227 × 3 = 681, 17.21 × 3 = 51.63 → 52
      after: { kcal: 681, proteinG: 52 },
      beforePerMeal: { kcal: 700, proteinG: 50 },
      // 681 / 2 = 340.5 → 341 (perMealValue), 52 / 2 = 26
      afterPerMeal: { kcal: 341, proteinG: 26 },
    });
  });
});

describe("planIngredientDeletion (B3-67)", () => {
  it("5번 ★12: 이 재료 하나만 든 레시피가 있으면 blockedBy에 이름이 온다 (휴지통 포함, 휴지통은 맨 뒤)", () => {
    const plan = planIngredientDeletion(SOY_ID, [
      recipe({ id: 9, name: "간장 소스", lines: [soy(30)], inTrash: true }),
      recipe({ id: 8, name: "된장국", lines: [soy(5)] }),
      recipe({ id: 7, name: "목살 간장구이", lines: [PORK, soy(15)] }),
    ]);
    expect(plan.blockedBy).toEqual([
      { id: 8, name: "된장국", inTrash: false },
      { id: 9, name: "간장 소스", inTrash: true },
    ]);
  });

  it("순서: 이름 가나다순, 휴지통 레시피는 맨 뒤", () => {
    const plan = planIngredientDeletion(SOY_ID, [
      recipe({
        id: 1,
        name: "가 휴지통",
        lines: [PORK, soy(1)],
        inTrash: true,
      }),
      recipe({ id: 2, name: "하 레시피", lines: [PORK, soy(1)] }),
      recipe({ id: 3, name: "나 레시피", lines: [PORK, soy(1)] }),
    ]);
    expect(plan.recipes.map((item) => item.name)).toEqual([
      "나 레시피",
      "하 레시피",
      "가 휴지통",
    ]);
  });

  it("쓰는 레시피가 없으면 빈 계획이다", () => {
    expect(planIngredientDeletion(SOY_ID, [])).toEqual({
      blockedBy: [],
      recipes: [],
      keptRecipes: [],
    });
  });
});

describe("planUnitChange (B3-68)", () => {
  it("1·2번: g → ml이면 줄은 분량 빈 줄(바꾸기 전 15 g)이 되고, 간장은 영양 값이 비어 0으로 빠진 채 다시 계산한다", () => {
    const plan = planUnitChange({ id: SOY_ID, unit: "g" }, "ml", [
      recipe({ id: 1, name: "목살 간장구이", lines: [PORK, RICE, soy(15)] }),
    ]);
    expect(plan.same).toBe(false);
    expect(plan.lines).toEqual([
      { recipeId: 1, amount: null, previous: { amount: 15, unit: "g" } },
    ]);
    expect(plan.recipes[0]).toMatchObject({
      lineBefore: { kind: "amount", amount: 15, unit: "g" },
      lineAfter: { kind: "blank", previous: { amount: 15, unit: "g" } },
      // 목살 340.5 + 현미밥 175 = 515.5 → 516
      after: { kcal: 516, proteinG: 29, carbG: 39, fatG: 26 },
      zeroIngredients: ["간장"],
    });
  });

  it("3번: 단위 → 분량 없음이면 줄은 단위 없는 줄이고 바꾸기 전 분량을 남기지 않는다", () => {
    const plan = planUnitChange({ id: SOY_ID, unit: "g" }, null, [
      recipe({ id: 1, name: "목살 간장구이", lines: [PORK, soy(15)] }),
    ]);
    expect(plan.lines).toEqual([{ recipeId: 1, amount: null, previous: null }]);
    expect(plan.recipes[0]?.lineAfter).toEqual({ kind: "no_amount" });
  });

  it("4번: 분량 없음 → 단위면 모든 줄이 바꾸기 전 분량 없는 분량 빈 줄이다", () => {
    const plan = planUnitChange({ id: KIMCHI.ingredientId, unit: null }, "g", [
      recipe({ id: 1, name: "가", lines: [PORK, KIMCHI] }),
      recipe({ id: 2, name: "나", lines: [RICE, KIMCHI] }),
    ]);
    expect(plan.lines).toEqual([
      { recipeId: 1, amount: null, previous: null },
      { recipeId: 2, amount: null, previous: null },
    ]);
    expect(
      plan.recipes.map((item) => [item.lineBefore, item.lineAfter]),
    ).toEqual([
      [{ kind: "no_amount" }, { kind: "blank", previous: null }],
      [{ kind: "no_amount" }, { kind: "blank", previous: null }],
    ]);
  });

  it("두 번 바꿔도(g → ml → 개) 처음 분량 15 g이 남는다", () => {
    const blank: ManagedLine = {
      ...soy(15),
      unit: "ml",
      amount: null,
      previous: { amount: 15, unit: "g" },
      nutrition: null,
    };
    const plan = planUnitChange({ id: SOY_ID, unit: "ml" }, "개", [
      recipe({ id: 1, name: "가", lines: [PORK, blank] }),
    ]);
    expect(plan.lines[0]?.previous).toEqual({ amount: 15, unit: "g" });
    expect(plan.recipes[0]?.lineBefore).toEqual({
      kind: "blank",
      previous: { amount: 15, unit: "g" },
    });
  });

  it("6번: 같은 단위면 same이고 바꿀 것이 없다", () => {
    expect(
      planUnitChange({ id: SOY_ID, unit: "g" }, "g", [
        recipe({ id: 1, name: "가", lines: [PORK, soy(15)] }),
      ]),
    ).toEqual({ same: true, recipes: [], keptRecipes: [], lines: [] });
    expect(
      planUnitChange({ id: KIMCHI.ingredientId, unit: null }, null, []),
    ).toMatchObject({ same: true });
  });
});

describe("줄 상태와 재료 화면 순서", () => {
  it("lineStateOf: 단위 없는 재료는 no_amount, 단위가 있는데 분량이 없으면 blank, 있으면 amount", () => {
    expect(lineStateOf(null, null, null)).toEqual({ kind: "no_amount" });
    expect(lineStateOf("ml", null, { amount: 15, unit: "g" })).toEqual({
      kind: "blank",
      previous: { amount: 15, unit: "g" },
    });
    expect(lineStateOf("g", 15, null)).toEqual({
      kind: "amount",
      amount: 15,
      unit: "g",
    });
  });

  it("재료 화면의 쓰는 레시피 (58.3-1): 분량 빔 칸이 먼저, 그다음 이름, 휴지통은 맨 뒤", () => {
    const blankSoy: ManagedLine = { ...soy(1), amount: null };
    const uses = [
      recipe({ id: 1, name: "가", lines: [PORK, soy(1)] }),
      recipe({ id: 2, name: "하", lines: [PORK, blankSoy] }),
      recipe({
        id: 3,
        name: "나 휴지통",
        lines: [PORK, blankSoy],
        inTrash: true,
      }),
      recipe({ id: 4, name: "나", lines: [PORK, soy(1)] }),
    ]
      .map((item) => toIngredientRecipeUse(item, SOY_ID))
      .sort(compareIngredientUses);
    expect(uses.map((use) => use.name)).toEqual([
      "하",
      "가",
      "나",
      "나 휴지통",
    ]);
  });

  it("readUnitValue: 단위 목록과 분량 없음(none·null)만 받는다", () => {
    expect(readUnitValue("ml")).toBe("ml");
    expect(readUnitValue("스쿱")).toBe("스쿱");
    expect(readUnitValue("none")).toBeNull();
    expect(readUnitValue(null)).toBeNull();
    expect(readUnitValue("kg")).toBeUndefined();
    expect(readUnitValue(undefined)).toBeUndefined();
    expect(readUnitValue(3)).toBeUndefined();
  });
});
