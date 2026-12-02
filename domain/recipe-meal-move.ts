/**
 * 끼니 옮기기 규칙 (v3 C-3, B3-23 2·5번, decisions 289·290행). 순수 함수다.
 *
 * 끼니가 하나뿐이던 레시피(점심 / 저녁 / 간식)를 끼니 여러 개(RecipeMeal)로 옮길 때 무엇이 되는가:
 * - 같은 사용자 안에서 **이름이 똑같은 레시피가 점심에도 저녁에도 있는** 레시피는 지금 끼니 그대로다
 *   (시드의 "소고기 등심 + 밥", "차돌박이 숙주볶음 + 밥", "돼지 목살 구이 + 밥"과 사용자가 만든 같은 이름 쌍).
 * - 나머지 점심·저녁 레시피는 모두 점심·저녁 둘 다가 된다. 가벼운 저녁 둘도 둘 다다 (290행).
 * - 간식은 간식 그대로다.
 * - 비활성 레시피도 같은 규칙이다 (활성 여부를 보지 않는다).
 *
 * 같은 규칙을 세 곳이 쓴다. 셋이 같은 결과인지 테스트가 본다 (db/recipe-meal-move.b3-23.test.ts).
 * - 기본 레시피(시드)의 끼니 값 (db/seed/recipes.ts의 meal)
 * - 이미 있는 사용자를 옮기는 마이그레이션 SQL (db/migrations/의 recipe_meal 데이터 마이그레이션)
 * - 이 함수
 */
import type { RecipeMeal, Slot } from "./recipe.ts";

export type SingleSlotRecipe = { name: string; slot: Slot };

/** 한 사용자의 레시피 전부(sameUserRecipes) 가운데 recipe가 옮긴 뒤 무슨 끼니가 되는가. */
export function movedMealOf(
  recipe: SingleSlotRecipe,
  sameUserRecipes: readonly SingleSlotRecipe[],
): RecipeMeal {
  if (recipe.slot === "snack") return "snack";
  const otherSlot: Slot = recipe.slot === "lunch" ? "dinner" : "lunch";
  const hasSameNamePair = sameUserRecipes.some(
    (other) => other.slot === otherSlot && other.name === recipe.name,
  );
  return hasSameNamePair ? recipe.slot : "lunch_dinner";
}
