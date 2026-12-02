import { describe, expect, it } from "vitest";
import { parseNutritionEstimateInput } from "./recipe-input.ts";
import { estimateRecipeNutrition } from "./recipe-nutrition.ts";

// B2-27 재료로 계산 (DB·네트워크 없이, 6번). 값은 티켓의 테스트용 값이다 (실제 재료 값은 B2-28).

const SIRLOIN = {
  id: 1,
  name: "등심",
  unit: "g" as const,
  nutrition: { kcal: 200, proteinG: 20, carbG: 0, fatG: 13 },
};
const RICE = {
  id: 2,
  name: "현미밥",
  unit: "개" as const,
  nutrition: { kcal: 175, proteinG: 3, carbG: 39, fatG: 1 },
};
const KIMCHI = { id: 3, name: "김치", unit: null, nutrition: null };
const DRUMSTICK = {
  id: 4,
  name: "테스트 닭다리",
  unit: "g" as const,
  nutrition: null,
};
const TOFU = {
  id: 5,
  name: "두부",
  unit: "모" as const,
  nutrition: { kcal: 228, proteinG: 24.24, carbG: 5.61, fatG: 14.34 },
};
const KNOWN = [SIRLOIN, RICE, KIMCHI, DRUMSTICK, TOFU];

function estimate(ingredients: unknown[]) {
  const parsed = parseNutritionEstimateInput({ ingredients }, KNOWN);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed));
  return estimateRecipeNutrition(parsed.lines);
}

const BASE = [
  { kind: "existing", ingredientId: 1, amount: 200 },
  { kind: "existing", ingredientId: 2, amount: 1 },
  { kind: "existing", ingredientId: 3, amount: null },
];

describe("estimateRecipeNutrition", () => {
  it("1번: 등심 200 g, 현미밥 1개, 김치 → kcal 575, 단백질 43, 탄수 39, 지방 27, 분량 없는 재료에 김치 (합계는 정수로 반올림)", () => {
    expect(estimate(BASE)).toEqual({
      kcal: 575,
      proteinG: 43,
      carbG: 39,
      fatG: 27,
      noAmountIngredients: ["김치"],
      noNutritionIngredients: [],
      perMeal: { kcal: 288, proteinG: 22, carbG: 20, fatG: 14 },
    });
  });

  it("2번: 영양 값이 없는 재료(테스트 닭다리 150 g)를 더하면 합계는 1번과 같고 영양 값이 없는 재료 목록에 온다", () => {
    expect(
      estimate([...BASE, { kind: "existing", ingredientId: 4, amount: 150 }]),
    ).toEqual({
      kcal: 575,
      proteinG: 43,
      carbG: 39,
      fatG: 27,
      noAmountIngredients: ["김치"],
      noNutritionIngredients: ["테스트 닭다리"],
      perMeal: { kcal: 288, proteinG: 22, carbG: 20, fatG: 14 },
    });
  });

  it("3번: 두부 1모당 228 kcal이면 0.5모는 114 kcal이다 (분량은 소수도 곱한다)", () => {
    expect(
      estimate([{ kind: "existing", ingredientId: 5, amount: 0.5 }]),
    ).toMatchObject({ kcal: 114 });
  });

  it("4번: 아직 저장하지 않은 새 재료(테스트 닭다리 100 g당 180·18·0·12) 150 g을 더하면 845·70·39·45다", () => {
    expect(
      estimate([
        ...BASE,
        {
          kind: "new",
          name: "테스트 닭다리",
          unit: "g",
          amount: 150,
          nutrition: { kcal: 180, proteinG: 18, carbG: 0, fatG: 12 },
        },
      ]),
    ).toEqual({
      kcal: 845,
      proteinG: 70,
      carbG: 39,
      fatG: 45,
      noAmountIngredients: ["김치"],
      noNutritionIngredients: [],
      perMeal: { kcal: 423, proteinG: 35, carbG: 20, fatG: 23 },
    });
  });

  it("기존 재료 줄에 영양 값을 넣어 보내도 쓰지 않는다 (DB 값, Q58 B)", () => {
    expect(
      estimate([
        {
          kind: "existing",
          ingredientId: 1,
          amount: 100,
          nutrition: { kcal: 1, proteinG: 1, carbG: 1, fatG: 1 },
        },
      ]),
    ).toMatchObject({ kcal: 200, proteinG: 20 });
  });

  it("재료가 없으면 합계 0이다", () => {
    expect(estimate([])).toEqual({
      kcal: 0,
      proteinG: 0,
      carbG: 0,
      fatG: 0,
      noAmountIngredients: [],
      noNutritionIngredients: [],
      perMeal: { kcal: 0, proteinG: 0, carbG: 0, fatG: 0 },
    });
  });
});

describe("parseNutritionEstimateInput: 줄 검사", () => {
  it("없는 재료 id, 분량 없음, 단위 없는 재료의 분량, 새 재료의 일부만 넣은 영양 값은 줄 번호와 함께 거절된다", () => {
    expect(
      parseNutritionEstimateInput(
        {
          ingredients: [
            { kind: "existing", ingredientId: 99, amount: 1 },
            { kind: "existing", ingredientId: 1, amount: "" },
            { kind: "existing", ingredientId: 3, amount: 1 },
            {
              kind: "new",
              name: "새것",
              unit: "g",
              amount: 10,
              nutrition: { kcal: 10, proteinG: "", carbG: 0, fatG: 0 },
            },
          ],
        },
        KNOWN,
      ),
    ).toEqual({
      ok: false,
      lineErrors: [
        { line: 0, field: "ingredient", code: "unknown_ingredient" },
        { line: 1, field: "amount", code: "required" },
        { line: 2, field: "amount", code: "not_allowed" },
      ],
      lineNutritionErrors: [{ line: 3, field: "proteinG", code: "required" }],
    });
  });
});
