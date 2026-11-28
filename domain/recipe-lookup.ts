/** 레시피 풀에서 id로 레시피를 찾는다. */
import type { PoolRecipe } from "./recipe.ts";

export type RecipeLookup = (recipeId: number) => PoolRecipe;

/**
 * id로 레시피를 찾아 주는 함수를 만든다.
 * 식단에 든 레시피가 풀에 없으면 넘긴 쪽의 실수이므로 오류를 던진다
 * (레시피는 지우지 않고 비활성화하므로 저장된 식단의 레시피는 항상 풀에 있다).
 */
export function createRecipeLookup(
  recipes: readonly PoolRecipe[],
): RecipeLookup {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  return (recipeId) => {
    const recipe = byId.get(recipeId);
    if (recipe === undefined) {
      throw new Error(`레시피 풀에 없는 레시피다: id ${recipeId}`);
    }
    return recipe;
  };
}
