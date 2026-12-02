/**
 * 재료로 계산 (B2-27, decisions.md 158행). 재료 줄의 기준 분량당 영양 × 분량을 더한다. DB·네트워크 없는 순수 함수다.
 *
 * - g·ml 재료는 100 g(ml)당 값 × (분량 ÷ 100), 그 밖(개·모·봉·스쿱·쪽)은 1단위당 값 × 분량. 분량은 소수도 곱한다 (두부 0.5모).
 * - 분량이 없는 재료(단위가 없는 5개: 김치, 다진마늘, 고추장, 올리브유, 소금·후추)는 더하지 않고 noAmountIngredients에 넣는다.
 * - 영양 값이 없는 재료도 더하지 않고 noNutritionIngredients에 넣는다. 두 목록은 계산한 폼에서만 보인다 (Q59 A: 저장하지 않음).
 * - 합계는 다 더한 뒤 정수로 반올림한다. 레시피의 칼로리·단백질·탄수·지방 칸이 정수라서다.
 * - 레시피에 아무것도 저장하지 않는다. 사람이 결과를 보고 고쳐 저장한다.
 */
import { isMeasuredUnit } from "./ingredient.ts";
import type {
  NutritionEstimateLine,
  RecipeLineError,
  RecipeLineNutritionError,
} from "./recipe-input.ts";

export type RecipeNutritionEstimate = {
  kcal: number;
  proteinG: number;
  carbG: number;
  fatG: number;
  /** 분량을 정하지 않아 더하지 않은 재료 이름 (줄 순서). */
  noAmountIngredients: string[];
  /** 영양 값이 없어 더하지 않은 재료 이름 (줄 순서). */
  noNutritionIngredients: string[];
};

export function estimateRecipeNutrition(
  lines: readonly NutritionEstimateLine[],
): RecipeNutritionEstimate {
  const totals = { kcal: 0, proteinG: 0, carbG: 0, fatG: 0 };
  const noAmountIngredients: string[] = [];
  const noNutritionIngredients: string[] = [];
  for (const line of lines) {
    if (line.unit === null || line.amount === null) {
      noAmountIngredients.push(line.name);
      continue;
    }
    if (line.nutrition === null) {
      noNutritionIngredients.push(line.name);
      continue;
    }
    // g·ml 재료는 100 단위 기준, 그 밖은 1단위 기준이다 (B3-30: 간장 100 ml당 57 kcal × 30 ml → 17.1 kcal)
    const factor = isMeasuredUnit(line.unit) ? line.amount / 100 : line.amount;
    totals.kcal += line.nutrition.kcal * factor;
    totals.proteinG += line.nutrition.proteinG * factor;
    totals.carbG += line.nutrition.carbG * factor;
    totals.fatG += line.nutrition.fatG * factor;
  }
  return {
    kcal: roundTotal(totals.kcal),
    proteinG: roundTotal(totals.proteinG),
    carbG: roundTotal(totals.carbG),
    fatG: roundTotal(totals.fatG),
    noAmountIngredients,
    noNutritionIngredients,
  };
}

/** 소수 오차(114.00000000001 등)를 먼저 정리하고 정수로 반올림한다. */
function roundTotal(value: number): number {
  return Math.round(Math.round(value * 1e6) / 1e6);
}

/** 재료로 계산(data/recipes.ts의 estimateRecipeFormNutrition, POST /api/recipes/nutrition-estimate)의 결과. */
export type EstimateRecipeNutritionResult =
  | { ok: true; estimate: RecipeNutritionEstimate }
  | {
      ok: false;
      reason: "invalid_input";
      lineErrors: RecipeLineError[];
      lineNutritionErrors: RecipeLineNutritionError[];
    };
