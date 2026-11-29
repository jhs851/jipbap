/**
 * 레시피 화면의 표시용 글자 (docs/design-v2.md 4.1, 4.4). 값은 서버가 준 그대로 쓴다.
 */
import type { MainProtein, Slot } from "../../../domain/recipe.ts";
import type { RecipeListItem } from "../../../domain/recipe-pool-view.ts";
import { formatNutrition, SLOT_LABELS } from "../plan/plan-format";

/** 주 단백질: 소 / 돼지 / 닭 / 해산물 / 두부 */
export const MAIN_PROTEIN_LABELS: Record<MainProtein, string> = {
  beef: "소",
  pork: "돼지",
  chicken: "닭",
  seafood: "해산물",
  tofu: "두부",
};

/** 목록의 슬롯 묶음 순서: 점심, 저녁, 간식 (4.1) */
export const LIST_SLOT_ORDER: readonly Slot[] = ["lunch", "dinner", "snack"];

export { SLOT_LABELS };

/** 목록 칸의 둘째 줄: `소 · 720 kcal · 단백질 60 g`. 간식은 주 단백질 없이 (4.1) */
export function formatRecipeLine(recipe: RecipeListItem): string {
  const nutrition = formatNutrition(recipe.kcal, recipe.proteinG);
  return recipe.mainProtein === null
    ? nutrition
    : `${MAIN_PROTEIN_LABELS[recipe.mainProtein]} · ${nutrition}`;
}
