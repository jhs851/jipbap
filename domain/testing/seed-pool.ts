/**
 * 테스트용 레시피 풀. db/seed/recipes.ts의 시드(SPEC 4장)를 그대로 가져와 id와 활성 여부만 붙인다.
 * 칼로리·단백질 값을 여기에 다시 적지 않는다. 시드 파일은 값만 담은 파일이라 DB에 접속하지 않는다.
 */
import { SEED_RECIPES } from "../../db/seed/recipes.ts";
import type { PoolRecipe, Slot } from "../recipe.ts";

/** 시드 레시피 19개. id는 시드 파일의 순서대로 1부터다. 전부 활성이다. */
export const SEED_POOL: readonly PoolRecipe[] = SEED_RECIPES.map(
  (recipe, index) => ({
    id: index + 1,
    name: recipe.name,
    slot: recipe.slot,
    mainProtein: recipe.mainProtein,
    kcal: recipe.kcal,
    proteinG: recipe.proteinG,
    isActive: true,
  }),
);

/** 끼니와 이름으로 시드 레시피를 찾는다. 같은 이름이 점심과 저녁에 따로 있어서 끼니를 함께 받는다. */
export function seedRecipe(slot: Slot, name: string): PoolRecipe {
  const found = SEED_POOL.find(
    (recipe) => recipe.slot === slot && recipe.name === name,
  );
  if (found === undefined) {
    throw new Error(`시드에 없는 레시피다: ${slot} "${name}"`);
  }
  return found;
}

/** 그 이름의 레시피(끼니 무관)를 비활성으로 바꾼 풀을 돌려준다. */
export function deactivate(
  pool: readonly PoolRecipe[],
  ...names: readonly string[]
): PoolRecipe[] {
  for (const name of names) {
    if (!pool.some((recipe) => recipe.name === name)) {
      throw new Error(`풀에 없는 이름이다: "${name}"`);
    }
  }
  return pool.map((recipe) =>
    names.includes(recipe.name) ? { ...recipe, isActive: false } : recipe,
  );
}

/** 그 끼니에서는 적은 이름의 레시피만 활성으로 남긴 풀을 돌려준다. 다른 끼니는 그대로다. */
export function keepOnly(
  pool: readonly PoolRecipe[],
  slot: Slot,
  ...names: readonly string[]
): PoolRecipe[] {
  return pool.map((recipe) =>
    recipe.slot === slot && !names.includes(recipe.name)
      ? { ...recipe, isActive: false }
      : recipe,
  );
}
