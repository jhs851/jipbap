/**
 * 기준 조합 수 (v3 C-4, B3-22 4~7번, tickets-v3 묶음 가 공통 용어). 휴지통 확인 창의 "하루 조합이 141가지에서 120가지로" 숫자다.
 *
 * 하루(점심·저녁·간식이 모두 레시피인 날)를 새로 고를 수 있는 레시피로 규칙 3(점심·저녁 주 단백질이 다름)과
 * 규칙 5(하루 기준 충족)에 맞게 짜는 (점심, 저녁, 간식) 조합의 수다. 식단 생성의 첫 단계(buildDayOptions)를 그대로 써서
 * 실제 생성과 같은 규칙으로 센다. 그래서 끼니 고르기(B3-23)·두 끼(B3-25)가 생성 규칙을 바꾸면 이 수도 함께 따라간다.
 * 비활성·숨긴 레시피는 세지 않는다 (풀의 isActive가 false).
 */
import { buildDayOptions } from "./day-options.ts";
import type { PoolRecipe } from "./recipe.ts";
import type { NutritionStandard } from "./settings.ts";
import type { DayLayout } from "./week-layout.ts";

/** 세 칸이 모두 레시피인 하루. 날짜는 세는 데 쓰지 않는다. */
const FULL_DAY: DayLayout = {
  date: "2026-01-05",
  kinds: { lunch: "recipe", snack: "recipe", dinner: "recipe" },
};

/** 하루 기준을 맞추는 (점심, 저녁, 간식) 조합의 수. */
export function countStandardDayCombos(
  recipes: readonly PoolRecipe[],
  standard: NutritionStandard,
): number {
  let count = 0;
  for (const option of buildDayOptions(FULL_DAY, recipes, standard)) {
    // 기준을 맞추는 간식이 있으면 그 간식들이 전부 snacks에 있다 (findClosestSnacks)
    if (option.cost.distance === 0) count += option.snacks.length;
  }
  return count;
}

/** 레시피 하나를 숨기기 전과 뒤의 기준 조합 수 (B3-22 4번). 이미 숨긴 레시피면 두 값이 같다. */
export type HidePreview = {
  /** 지금 값. */
  current: number;
  /** 그 레시피를 숨긴 뒤 값. */
  afterHide: number;
};

export function previewHide(
  recipes: readonly PoolRecipe[],
  recipeId: number,
  standard: NutritionStandard,
): HidePreview {
  const hidden = recipes.map((recipe) =>
    recipe.id === recipeId ? { ...recipe, isActive: false } : recipe,
  );
  return {
    current: countStandardDayCombos(recipes, standard),
    afterHide: countStandardDayCombos(hidden, standard),
  };
}
