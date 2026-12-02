/**
 * 레시피 화면의 표시용 글자 (docs/design-v2.md 4.1, 4.4). 값은 서버가 준 그대로 쓴다.
 */
import type { IngredientUnit } from "../../../domain/ingredient.ts";
import type { MainProtein, Slot } from "../../../domain/recipe.ts";
import type { RecipeListItem } from "../../../domain/recipe-pool-view.ts";
import { formatKcal, SLOT_LABELS } from "../plan/plan-format";

/** 주 단백질: 소 / 돼지 / 닭 / 해산물 / 두부 */
export const MAIN_PROTEIN_LABELS: Record<MainProtein, string> = {
  beef: "소",
  pork: "돼지",
  chicken: "닭",
  seafood: "해산물",
  tofu: "두부",
};

export { SLOT_LABELS };

/**
 * 레시피의 끼니 글자 (design-v3 37.0): `점심·저녁` / `점심만` / `저녁만` / `간식`.
 * 서버의 meals 모양(["lunch", "dinner"] 등)을 그대로 읽는다. 순서·겹침은 보지 않는다.
 */
export function formatMeals(meals: readonly Slot[]): string {
  if (meals.includes("snack")) return "간식";
  const lunch = meals.includes("lunch");
  const dinner = meals.includes("dinner");
  if (lunch && dinner) return "점심·저녁";
  return lunch ? "점심만" : "저녁만";
}

/**
 * 목록 칸의 둘째 줄: `점심·저녁 · 소 · 720 kcal` (design-v3 37.3). 간식은 끼니·주 단백질 없이 `340 kcal` (4.1, 22.1).
 * withMeals가 거짓이면 끼니 글자를 두지 않는다. 단백질은 셋째 줄 탄수와 지방 사이로 옮겼다.
 */
export function formatRecipeLine(
  recipe: RecipeListItem,
  withMeals: boolean,
): string {
  // 두 끼 레시피는 한 끼 몫(서버 perMeal)에 "한 끼"를 붙인다 (design-v3 38.2)
  const twoMeals = recipe.twoMeals === true;
  const kcal = formatKcal((recipe.perMeal ?? recipe).kcal);
  const parts = [
    ...(withMeals ? [formatMeals(recipe.meals ?? [recipe.slot])] : []),
    ...(recipe.mainProtein === null
      ? []
      : [MAIN_PROTEIN_LABELS[recipe.mainProtein]]),
    twoMeals ? `한 끼 ${kcal}` : kcal,
  ];
  return parts.join(" · ");
}

/** 기준 분량: g 재료 `100 g`, ml 재료 `100 ml` (design-v3 41.3), 그 밖 `1개`·`1모` 등 (15.5) */
export function formatBasis(unit: IngredientUnit): string {
  return unit === "g" || unit === "ml" ? `100 ${unit}` : `1${unit}`;
}

/** 재료 영양 숫자: 소수 둘째 자리까지, 끝의 0은 뗀다 (`24.45`, `18.6`, `0`, 15.5) */
export function formatNutritionNumber(value: number): string {
  const [whole = "0", fraction] = String(Number(value.toFixed(2))).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}
