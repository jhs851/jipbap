/**
 * 테스트용 레시피 풀. db/seed/recipes.ts의 시드(SPEC 4장)를 그대로 가져와 id와 활성 여부만 붙인다.
 * 칼로리·단백질 값을 여기에 다시 적지 않는다. 시드 파일은 값만 담은 파일이라 DB에 접속하지 않는다.
 */
import { SEED_RECIPES } from "../../db/seed/recipes.ts";
import { type PoolRecipe, type Slot, servesSlot } from "../recipe.ts";

/**
 * 시드 레시피 19개. id는 시드 파일의 순서대로 1부터다. 전부 활성이다.
 * 끼니는 지금 시드 값(v3 B3-23 뒤: 점심만 3·저녁만 3·둘 다 9·간식 4)이다.
 */
export const SEED_POOL: readonly PoolRecipe[] = SEED_RECIPES.map(
  (recipe, index) => ({
    id: index + 1,
    name: recipe.name,
    meal: recipe.meal,
    mainProtein: recipe.mainProtein,
    kcal: recipe.kcal,
    proteinG: recipe.proteinG,
    isActive: true,
  }),
);

/**
 * 끼니를 옮기기 전(v3 C-3 전) 시드 풀: SPEC 4장 그대로 점심 8·저녁 7·간식 4. id는 SEED_POOL과 같다.
 * B3-24 4번처럼 옮기기 전과 뒤를 나란히 셀 때, 그리고 옮기기 전 풀을 전제로 쓴 v1·v2 생성 테스트가 쓴다.
 */
export const LEGACY_SEED_POOL: readonly PoolRecipe[] = SEED_POOL.map(
  (recipe, index) => ({ ...recipe, meal: SEED_RECIPES[index].slot }),
);

/**
 * 끼니(SPEC 4장 표의 끼니)와 이름으로 시드 레시피를 찾는다. 같은 이름이 점심과 저녁에 따로 있어서 끼니를 함께 받는다.
 * pool을 주면 그 풀에서 같은 id를 찾는다 (LEGACY_SEED_POOL 등).
 */
export function seedRecipe(
  slot: Slot,
  name: string,
  pool: readonly PoolRecipe[] = SEED_POOL,
): PoolRecipe {
  // SPEC 표의 끼니가 같은 것, 없으면 옮긴 끼니가 그 칸에 쓰이는 것 (둘 다인 "연어 구이 + 밥"을 점심 칸에 적을 때)
  const index =
    [
      SEED_RECIPES.findIndex(
        (recipe) => recipe.slot === slot && recipe.name === name,
      ),
      SEED_RECIPES.findIndex(
        (recipe) => servesSlot(recipe.meal, slot) && recipe.name === name,
      ),
    ].find((found) => found >= 0) ?? -1;
  const found = pool.find((recipe) => recipe.id === index + 1);
  if (index < 0 || found === undefined) {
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

/**
 * 그 끼니 칸에 쓸 수 있는 레시피 가운데 적은 이름의 레시피만 활성으로 남긴 풀을 돌려준다. 다른 레시피는 그대로다.
 * 점심·저녁 둘 다인 레시피는 점심에도 저녁에도 걸린다.
 */
export function keepOnly(
  pool: readonly PoolRecipe[],
  slot: Slot,
  ...names: readonly string[]
): PoolRecipe[] {
  return pool.map((recipe) =>
    servesSlot(recipe.meal, slot) && !names.includes(recipe.name)
      ? { ...recipe, isActive: false }
      : recipe,
  );
}

/** seedRecipe의 옮기기 전 풀 판 (LEGACY_SEED_POOL에서 찾는다). */
export function legacySeedRecipe(slot: Slot, name: string): PoolRecipe {
  return seedRecipe(slot, name, LEGACY_SEED_POOL);
}
