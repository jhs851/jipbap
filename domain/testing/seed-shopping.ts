/**
 * 장보기 테스트용 재료와 레시피별 재료. db/seed/의 시드(SPEC 4장)를 그대로 가져와 id만 붙인다.
 * 분량을 여기에 다시 적지 않는다. 시드 파일은 값만 담은 파일이라 DB에 접속하지 않는다.
 */
import { SEED_INGREDIENTS } from "../../db/seed/ingredients.ts";
import { SEED_RECIPES } from "../../db/seed/recipes.ts";
import type {
  RecipeIngredientAmount,
  ShoppingIngredient,
} from "../shopping-list.ts";
import type { ShoppingViewIngredient } from "../shopping-list-view.ts";
import { SEED_POOL } from "./seed-pool.ts";

/** 시드 재료 23개. id는 시드 파일의 순서대로 1부터다. */
export const SEED_SHOPPING_INGREDIENTS: readonly ShoppingIngredient[] =
  SEED_INGREDIENTS.map((ingredient, index) => ({
    id: index + 1,
    name: ingredient.name,
    category: ingredient.category,
    unit: ingredient.unit,
    isStaple: ingredient.isStaple,
  }));

/** 이름으로 시드 재료를 찾는다. */
export function seedIngredient(name: string): ShoppingIngredient {
  const found = SEED_SHOPPING_INGREDIENTS.find(
    (ingredient) => ingredient.name === name,
  );
  if (found === undefined) throw new Error(`시드에 없는 재료다: "${name}"`);
  return found;
}

/** 시드 레시피 19개의 재료. 레시피 id는 SEED_POOL과 같다 (시드 파일의 순서대로 1부터). */
export const SEED_RECIPE_INGREDIENTS: readonly RecipeIngredientAmount[] =
  SEED_RECIPES.flatMap((recipe, index) =>
    recipe.ingredients.map((row) => ({
      recipeId: SEED_POOL[index].id,
      ingredientId: seedIngredient(row.name).id,
      amount: row.amount,
    })),
  );

/** 그 이름의 재료만 상시 재고 여부를 바꾼 재료 목록을 돌려준다 (설정에서 추가·해제한 것과 같다). */
export function withStaple(
  name: string,
  isStaple: boolean,
): ShoppingIngredient[] {
  seedIngredient(name);
  return SEED_SHOPPING_INGREDIENTS.map((ingredient) =>
    ingredient.name === name ? { ...ingredient, isStaple } : ingredient,
  );
}

/** 시드 재료 23개에 쿠팡 검색어와 구매 묶음 크기를 붙인 것 (장보기 화면 값, B-16). id는 SEED_SHOPPING_INGREDIENTS와 같다. */
export const SEED_VIEW_INGREDIENTS: readonly ShoppingViewIngredient[] =
  SEED_INGREDIENTS.map((ingredient, index) => ({
    ...SEED_SHOPPING_INGREDIENTS[index],
    coupangQuery: ingredient.coupangQuery ?? ingredient.name,
    packSize: ingredient.packSize ?? null,
    coupangProduct: null,
  }));
