import { describe, expect, it } from "vitest";
import { fillQuantityOf } from "./coupang-product.ts";
import { coupangQueryWithWeight } from "./coupang-weight.ts";
import { INGREDIENT_UNITS } from "./ingredient.ts";
import { nutritionBasisOf } from "./ingredient-nutrition.ts";
import { estimateRecipeNutrition } from "./recipe-nutrition.ts";

// B3-30 ml 단위 (v3 C-6, decisions 291행). 순수 함수 쪽: 단위 목록, 영양 기준, 재료로 계산, 쿠팡 채울 수량·검색어.

const SOY = { kcal: 57, proteinG: 8.8, carbG: 7.4, fatG: 0 };

describe("B3-30 1번: 단위 목록", () => {
  it("ml가 들어 있다 (시드 재료의 단위는 data/ml-unit.b3-30.test.ts가 본다)", () => {
    expect(INGREDIENT_UNITS).toContain("ml");
  });
});

describe("B3-30 2번: ml 영양은 100 ml당 (g처럼 100 단위)", () => {
  it("기준 분량은 100 ml다", () => {
    expect(nutritionBasisOf("ml")).toEqual({ amount: 100, unit: "ml" });
    expect(nutritionBasisOf("g")).toEqual({ amount: 100, unit: "g" });
    expect(nutritionBasisOf("개")).toEqual({ amount: 1, unit: "개" });
  });

  it("간장 100 ml당 57 kcal·단백질 8.8 g이면 30 ml는 17.1 kcal·2.64 g이고, 합계 자릿수 규칙(다 더한 뒤 정수 반올림)대로 17 kcal·3 g이 온다", () => {
    expect(
      estimateRecipeNutrition([
        { name: "간장", unit: "ml", amount: 30, nutrition: SOY },
      ]),
    ).toMatchObject({ kcal: 17, proteinG: 3 });
    // 소수 자리가 맞는지: 열 배(300 ml)면 171 kcal·26.4 g → 171·26
    expect(
      estimateRecipeNutrition([
        { name: "간장", unit: "ml", amount: 300, nutrition: SOY },
      ]),
    ).toMatchObject({ kcal: 171, proteinG: 26 });
    // 다른 줄과 더한 뒤 반올림한다: 30 ml 셋 = 51.3 kcal·7.92 g → 51·8 (줄마다 반올림하면 51·9)
    const line = {
      name: "간장",
      unit: "ml" as const,
      amount: 30,
      nutrition: SOY,
    };
    expect(
      estimateRecipeNutrition([
        line,
        { ...line, name: "간장2" },
        { ...line, name: "간장3" },
      ]),
    ).toMatchObject({ kcal: 51, proteinG: 8 });
  });
});

describe("B3-30 4번 (경계): 쿠팡 채울 수량은 g처럼 필요량의 90% 규칙", () => {
  it.each([
    [450, 1],
    [500, 1],
    [1000, 2],
    [1100, 2],
    [1120, 3],
    [50, 1],
  ])("1개의 양 500 ml, 필요량 %i ml → %i개", (needed, count) => {
    expect(fillQuantityOf("ml", needed, 500)).toBe(count);
  });

  it("딱 90%: 필요량 1,000 ml, 1개의 양 450 ml → 2개(900 ml)", () => {
    expect(fillQuantityOf("ml", 1000, 450)).toBe(2);
  });

  it("g와 같은 결과다", () => {
    for (const needed of [50, 450, 500, 990, 1000, 1100, 1120, 1999]) {
      expect(fillQuantityOf("ml", needed, 500)).toBe(
        fillQuantityOf("g", needed, 500),
      );
    }
  });
});

describe("B3-30 5번: ml 재료의 쿠팡 검색어에는 무게·용량이 붙지 않는다 (g만)", () => {
  it("참기름 90 ml → 검색어 그대로", () => {
    expect(
      coupangQueryWithWeight({
        query: "참기름",
        ingredientName: "참기름",
        item: { kind: "quantity", unit: "ml", neededAmount: 90 },
      }),
    ).toBe("참기름");
    expect(
      coupangQueryWithWeight({
        query: "참기름",
        ingredientName: "참기름",
        item: { kind: "quantity", unit: "g", neededAmount: 90 },
      }),
    ).toBe("참기름 300g");
  });
});
