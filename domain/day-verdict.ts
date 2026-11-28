/**
 * 하루 판정 (B-08). 하루 합계를 설정의 기준과 비교한다. 화면의 상태 표시와 식단 생성이 같은 함수를 쓴다.
 *
 * - 기준 충족: 칼로리가 기준의 90%~110% (경계 포함), 단백질이 기준의 90% 이상. 단백질 상한은 없다 (S2).
 * - 치팅·외식·스킵이 하나라도 있는 날은 판정하지 않는다 (Q4).
 * - SPEC 2장의 끼니별 목표 범위는 참고값이라 여기서 쓰지 않는다 (S1).
 */
import type { PlanItemKind } from "./plan.ts";
import type { NutritionStandard } from "./settings.ts";

/** 기준에서 벗어난 사유. 칼로리 부족 / 칼로리 초과 / 단백질 부족. */
export const NUTRITION_GAPS = ["kcal_low", "kcal_high", "protein_low"] as const;
export type NutritionGap = (typeof NUTRITION_GAPS)[number];

/** 하루 판정의 결과. 기준 충족 / 기준 벗어남 / 판정 제외. */
export const DAY_STATUSES = ["met", "missed", "excluded"] as const;
export type DayStatus = (typeof DAY_STATUSES)[number];

/** 칼로리(kcal)와 단백질(g)의 합계. */
export type NutritionTotals = {
  kcal: number;
  proteinG: number;
};

export type DayVerdict = NutritionTotals & {
  status: DayStatus;
  /** status가 "missed"일 때만 들어 있다. 칼로리와 단백질이 둘 다 벗어나면 둘 다 들어 있다. */
  reasons: readonly NutritionGap[];
};

/** 판정에 넘기는 끼니 하나. 레시피 칸이면 그 레시피의 칼로리와 단백질을 함께 준다. */
export type JudgedMeal =
  | { kind: "recipe"; recipe: NutritionTotals }
  | { kind: Exclude<PlanItemKind, "recipe">; recipe: null };

/**
 * 기준 범위에서 얼마나 벗어났는지. 소수 오차를 피하려고 10을 곱한 값으로 센다.
 * (기준의 90%와 110%를 "합계 × 10"과 "기준 × 9", "기준 × 11"의 비교로 바꾼 것이다.)
 * 범위 안이면 셋 다 0이다.
 */
function measureDeviation(
  totals: NutritionTotals,
  standard: NutritionStandard,
) {
  return {
    kcalBelow: Math.max(0, standard.dailyKcal * 9 - totals.kcal * 10),
    kcalAbove: Math.max(0, totals.kcal * 10 - standard.dailyKcal * 11),
    proteinBelow: Math.max(
      0,
      standard.dailyProteinG * 9 - totals.proteinG * 10,
    ),
  };
}

/** 하루 합계가 기준에서 벗어난 사유를 돌려준다. 빈 배열이면 기준 충족이다. */
export function findNutritionGaps(
  totals: NutritionTotals,
  standard: NutritionStandard,
): NutritionGap[] {
  const deviation = measureDeviation(totals, standard);
  const gaps: NutritionGap[] = [];
  if (deviation.kcalBelow > 0) gaps.push("kcal_low");
  if (deviation.kcalAbove > 0) gaps.push("kcal_high");
  if (deviation.proteinBelow > 0) gaps.push("protein_low");
  return gaps;
}

/**
 * 기준 범위에서 벗어난 정도를 숫자 하나로 돌려준다. 0이면 기준 충족이고, 클수록 멀다.
 * 기준을 맞추는 조합이 없을 때 "가장 가까운 조합"을 고르는 데 쓴다 (Q4).
 * 칼로리가 벗어난 비율과 단백질이 벗어난 비율을 더한 값에 비례한다
 * (kcal과 g을 그대로 더할 수 없어서 각각 기준에 대한 비율로 바꿔 더한다).
 */
export function distanceFromStandard(
  totals: NutritionTotals,
  standard: NutritionStandard,
): number {
  const deviation = measureDeviation(totals, standard);
  return (
    (deviation.kcalBelow + deviation.kcalAbove) * standard.dailyProteinG +
    deviation.proteinBelow * standard.dailyKcal
  );
}

/** 끼니들의 칼로리와 단백질을 더한다. 외식·스킵·치팅 칸은 0으로 센다. */
export function sumNutrition(meals: readonly JudgedMeal[]): NutritionTotals {
  let kcal = 0;
  let proteinG = 0;
  for (const meal of meals) {
    if (meal.kind !== "recipe") continue;
    kcal += meal.recipe.kcal;
    proteinG += meal.recipe.proteinG;
  }
  return { kcal, proteinG };
}

/**
 * 하루의 세 끼(점심, 간식, 저녁)를 받아 판정한다.
 * 합계는 어느 경우에나 함께 나온다. 레시피가 아닌 칸이 하나라도 있으면 "판정 제외"다.
 */
export function judgeDay(
  meals: readonly JudgedMeal[],
  standard: NutritionStandard,
): DayVerdict {
  const totals = sumNutrition(meals);
  if (meals.some((meal) => meal.kind !== "recipe")) {
    return { ...totals, status: "excluded", reasons: [] };
  }
  const reasons = findNutritionGaps(totals, standard);
  return {
    ...totals,
    status: reasons.length === 0 ? "met" : "missed",
    reasons,
  };
}
