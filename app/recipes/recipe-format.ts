/**
 * 레시피 화면의 표시용 글자 (docs/design.md 4.1, 4.3, 1.11). 값은 be가 준 그대로 쓴다.
 */
import type { IngredientCategory } from "@/domain/ingredient";
import type { MainProtein } from "@/domain/recipe";
import type { RecipeListItem } from "@/domain/recipe-pool-view";
import { formatNutrition } from "../(plan)/plan-format";

/** 주 단백질: 소 / 돼지 / 닭 / 해산물 / 두부 (4.3) */
export const MAIN_PROTEIN_LABELS: Record<MainProtein, string> = {
  beef: "소",
  pork: "돼지",
  chicken: "닭",
  seafood: "해산물",
  tofu: "두부",
};

/** 새 재료의 카테고리: 단백질 / 탄수화물 / 채소·양념 (4.3) */
export const CATEGORY_LABELS: Record<IngredientCategory, string> = {
  protein: "단백질",
  carb: "탄수화물",
  veg_seasoning: "채소·양념",
};

/** 목록 카드의 아랫줄: `소 · 720 kcal · 단백질 60 g`. 간식은 주 단백질 없이 `340 kcal · 단백질 50 g` (4.1) */
export function formatRecipeLine(recipe: RecipeListItem) {
  const nutrition = formatNutrition(recipe.kcal, recipe.proteinG);
  return recipe.mainProtein === null
    ? nutrition
    : `${MAIN_PROTEIN_LABELS[recipe.mainProtein]} · ${nutrition}`;
}
