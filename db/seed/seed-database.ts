/**
 * 시드를 DB에 넣는다 (B-03 재료, B-04 레시피, B-05 설정 기본값). 실제 DB와 테스트용 메모리 DB에 같은 함수를 쓴다.
 *
 * 여러 번 실행해도 중복이 생기지 않는다. "없는 것만 넣는다"가 규칙이다.
 * - 재료: 같은 이름이 이미 있으면 건드리지 않는다 (ingredients.name은 고유하다).
 * - 레시피: 같은 끼니에 같은 이름이 이미 있으면 그 레시피와 재료 연결을 건드리지 않는다.
 * - 설정: 설정 줄이 이미 있으면 건드리지 않는다 (설정은 한 줄뿐이다).
 * 그래서 앱에서 고친 값(쿠팡 검색어, 칼로리, 설정 등)이 시드를 다시 돌려도 되돌아가지 않는다.
 *
 * 전체가 트랜잭션 하나다. 중간에 실패하면 아무것도 들어가지 않는다.
 */
import type { Database } from "../database.ts";
import {
  ingredients,
  recipeIngredients,
  recipes,
  settings,
} from "../schema.ts";
import { SEED_INGREDIENT_NUTRITION } from "./ingredient-nutrition.ts";
import { SEED_INGREDIENTS } from "./ingredients.ts";
import {
  roundCarbFat,
  SEED_RECIPE_CARB_FAT,
  type SeedRecipeCarbFat,
} from "./recipe-carb-fat.ts";
import { SEED_RECIPES, type SeedRecipe } from "./recipes.ts";
import {
  SEED_CARB_FAT_STANDARD,
  SEED_DISLIKED_INGREDIENTS,
  SEED_SETTINGS,
} from "./settings.ts";

/** 시드 레시피의 탄수·지방 추정치. 19개 모두 있어야 한다 (없으면 시드 파일끼리 어긋난 것이라 던진다). */
function carbFatOf(recipe: SeedRecipe): SeedRecipeCarbFat {
  const found = SEED_RECIPE_CARB_FAT.find(
    (entry) => entry.slot === recipe.slot && entry.name === recipe.name,
  );
  if (found === undefined) {
    throw new Error(`시드 레시피 "${recipe.name}"의 탄수·지방 값이 없습니다.`);
  }
  return found;
}

export type SeedResult = {
  /** 이번 실행에서 새로 넣은 재료 수. */
  ingredientsAdded: number;
  /** 이번 실행에서 새로 넣은 레시피 수. */
  recipesAdded: number;
  /** 이번 실행에서 설정 기본값을 넣었는지. 설정 줄이 이미 있었으면 false다. */
  settingsAdded: boolean;
};

export async function seedDatabase(db: Database): Promise<SeedResult> {
  return db.transaction(async (tx) => {
    const addedIngredients = await tx
      .insert(ingredients)
      .values(
        SEED_INGREDIENTS.map((ingredient) => {
          // 재료 영양 값과 출처 (B2-28). 단위가 없는 5개는 없다
          const nutrition = SEED_INGREDIENT_NUTRITION.find(
            (entry) => entry.name === ingredient.name,
          );
          return {
            name: ingredient.name,
            category: ingredient.category,
            unit: ingredient.unit,
            isStaple: ingredient.isStaple,
            coupangQuery: ingredient.coupangQuery ?? ingredient.name,
            packSize: ingredient.packSize ?? null,
            nutritionKcal: nutrition?.nutrition.kcal ?? null,
            nutritionProteinG: nutrition?.nutrition.proteinG ?? null,
            nutritionCarbG: nutrition?.nutrition.carbG ?? null,
            nutritionFatG: nutrition?.nutrition.fatG ?? null,
            nutritionSource: nutrition?.source ?? null,
          };
        }),
      )
      .onConflictDoNothing({ target: ingredients.name })
      .returning({ id: ingredients.id });

    const ingredientRows = await tx
      .select({ id: ingredients.id, name: ingredients.name })
      .from(ingredients);
    const ingredientIdByName = new Map(
      ingredientRows.map((row) => [row.name, row.id]),
    );

    const recipeRows = await tx
      .select({ slot: recipes.slot, name: recipes.name })
      .from(recipes);
    const existingRecipes = new Set(
      recipeRows.map((row) => `${row.slot}/${row.name}`),
    );

    let recipesAdded = 0;
    for (const recipe of SEED_RECIPES) {
      if (existingRecipes.has(`${recipe.slot}/${recipe.name}`)) {
        continue;
      }

      const carbFat = carbFatOf(recipe);
      const [inserted] = await tx
        .insert(recipes)
        .values({
          name: recipe.name,
          slot: recipe.slot,
          mainProtein: recipe.mainProtein,
          kcal: recipe.kcal,
          proteinG: recipe.proteinG,
          // 탄수·지방은 PO2-01 추정치다 (B2-11, recipe-carb-fat.ts)
          carbG: roundCarbFat(carbFat.carbG),
          fatG: roundCarbFat(carbFat.fatG),
          carbFatEstimated: true,
        })
        .returning({ id: recipes.id });
      if (inserted === undefined) {
        throw new Error(`레시피를 넣지 못했습니다: ${recipe.name}`);
      }

      await tx.insert(recipeIngredients).values(
        recipe.ingredients.map((item) => {
          const ingredientId = ingredientIdByName.get(item.name);
          if (ingredientId === undefined) {
            throw new Error(
              `시드 레시피 "${recipe.name}"의 재료 "${item.name}"이 재료 시드에 없습니다.`,
            );
          }
          return {
            recipeId: inserted.id,
            ingredientId,
            amount: item.amount,
          };
        }),
      );
      recipesAdded += 1;
    }

    const addedSettings = await tx
      .insert(settings)
      .values({
        ...SEED_SETTINGS,
        ...SEED_CARB_FAT_STANDARD,
        dislikedIngredients: SEED_DISLIKED_INGREDIENTS,
      })
      .onConflictDoNothing({ target: settings.id })
      .returning({ id: settings.id });

    return {
      ingredientsAdded: addedIngredients.length,
      recipesAdded,
      settingsAdded: addedSettings.length > 0,
    };
  });
}
