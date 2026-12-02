/**
 * 끼니별 목표 범위 (B-3, B2-40, SPEC 2장 "끼니별 목표 범위"). 값과 판정하는 순수 함수만 둔다.
 *
 * - SPEC 2장 표 그대로인 **고정 참고값**이다. 하루 기준 설정을 바꿔도 바뀌지 않는다 (사용자별로 바꾸는 것은 v3 V3-2와 함께 본다).
 * - 식단 생성·판정·검증에는 쓰지 않는다 (SPEC 3장 규칙 5 해석). 레시피 폼에서 벗어나면 **경고만** 하고 저장은 막지 않는다.
 * - 양 끝은 범위 안이다 (점심 620·780 kcal는 경고 없음, 619·781은 경고).
 * - 앱이 범위를 따로 들고 있지 않게 서버가 범위(GET /api/recipes의 view.targetRanges)와 판정(저장 결과의 warnings)을 준다.
 */
import {
  perMealValue,
  type RecipeMeal,
  type Slot,
  slotsOfMeal,
} from "./recipe.ts";

export type TargetRange = { min: number; max: number };
export type TargetRangeField = "kcal" | "proteinG";
export type MealTargetRanges = Record<
  Slot,
  Record<TargetRangeField, TargetRange>
>;

export const MEAL_TARGET_RANGES: MealTargetRanges = {
  lunch: { kcal: { min: 620, max: 780 }, proteinG: { min: 45, max: 65 } },
  snack: { kcal: { min: 190, max: 340 }, proteinG: { min: 25, max: 50 } },
  dinner: { kcal: { min: 625, max: 755 }, proteinG: { min: 48, max: 65 } },
};

/** 범위 밖 경고 하나. 저장을 막지 않는다. */
export type TargetRangeWarning = {
  field: TargetRangeField;
  /** low: 범위보다 낮음, high: 범위보다 높음 */
  direction: "low" | "high";
  slot: Slot;
  min: number;
  max: number;
};

/**
 * 칼로리·단백질 순서로 범위 밖인 항목을 돌려준다. 값이 없으면(null) 그 항목은 판정하지 않는다 (B2-40 3번).
 * 점심·저녁 둘 다인 레시피(B3-23)는 끼니마다 따로 본다 (B3-24 6번, design-v3 37.2): 한 항목 안에서 점심, 저녁 순서다.
 * 예: 칼로리 760이면 점심(620~780)은 안이라 경고가 없고 저녁(625~755)만 "높음"이다.
 * 두 끼 레시피(B3-25)는 넣은 값(두 끼 몫)의 한 끼 몫으로 본다 (1,400 kcal → 700 kcal).
 */
export function targetRangeWarningsOf(recipe: {
  meal: RecipeMeal;
  kcal: number | null;
  proteinG: number | null;
  twoMeals?: boolean;
}): TargetRangeWarning[] {
  const warnings: TargetRangeWarning[] = [];
  for (const field of ["kcal", "proteinG"] as const) {
    const value = perMealValue(recipe[field], recipe.twoMeals ?? false);
    if (value === null) continue;
    for (const slot of slotsOfMeal(recipe.meal)) {
      const { min, max } = MEAL_TARGET_RANGES[slot][field];
      if (value < min || value > max) {
        warnings.push({
          field,
          direction: value < min ? "low" : "high",
          slot,
          min,
          max,
        });
      }
    }
  }
  return warnings;
}
