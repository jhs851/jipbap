/**
 * 레시피 시드 (B-04). SPEC 4장의 점심 8개, 저녁 7개, 간식 4개.
 * 지금은 타입만 있고 목록은 비어 있다. 값은 B-04에서 넣는다.
 *
 * - 이름, 칼로리, 단백질, 분량은 SPEC 4장 표 그대로다. 값을 바꾸거나 레시피를 더하지 않는다.
 * - 저녁의 칼로리와 단백질은 괄호 밖 값(현미밥 130g 포함)이다.
 * - 재료는 SPEC 표의 "재료" 칸에 적힌 순서대로 적었다.
 * - SPEC이 분량을 적지 않은 재료:
 *   양파는 1끼당 1개, 마늘(통마늘)은 1끼당 10쪽 (SPEC 4장 "분량이 적히지 않은 재료", Q9).
 *   김치, 다진마늘, 고추장, 올리브유는 분량을 정하지 않는다(null).
 * - 현미밥 130g은 즉석 현미밥 1개다. 두부 반 모는 0.5모다.
 * - 주 단백질 분류는 docs/tickets.md B-04 4번(Q2)을 따른다.
 */
import type { MainProtein, Slot } from "../../domain/recipe.ts";

export type SeedRecipeIngredient = {
  /** db/seed/ingredients.ts의 재료 이름. */
  name: string;
  /** 재료의 단위로 센 분량. 분량을 정하지 않는 품목은 null. */
  amount: number | null;
};

export type SeedRecipe = {
  slot: Slot;
  name: string;
  mainProtein: MainProtein | null;
  kcal: number;
  proteinG: number;
  ingredients: readonly SeedRecipeIngredient[];
};

export const SEED_RECIPES: readonly SeedRecipe[] = [];
