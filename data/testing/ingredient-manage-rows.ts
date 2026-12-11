/**
 * 재료 관리 테스트(B3-67·B3-68·B3-72)의 준비물. 테스트 파일에서만 쓴다.
 *
 * 테스트마다 새 사용자(시드 재료 23개·레시피 19개)를 만든다. 재료를 지우거나 단위를 바꾸면 시드가 바뀌므로
 * DB를 되돌리는 대신 사람을 새로 만든다 (다른 테스트의 줄과 섞이지 않는다).
 */
import { and, eq } from "drizzle-orm";
import type { Database } from "../../db/database.ts";
import { ingredients, recipeIngredients, recipes } from "../../db/schema.ts";
import { seedTestOwner } from "../../db/testing/test-owner.ts";
import type { UserId } from "../../domain/account.ts";
import type { IngredientUnit } from "../../domain/ingredient.ts";
import type { RecipeMeal } from "../../domain/recipe.ts";

let users = 0;

/** 시드를 가진 새 승인 사용자. */
export async function newSeededUser(
  db: Database,
  label: string,
): Promise<UserId> {
  users += 1;
  const userId = `${label}-${users}` as UserId;
  await seedTestOwner(db, userId);
  return userId;
}

export async function ingredientIdOf(
  db: Database,
  userId: UserId,
  name: string,
): Promise<number> {
  const [row] = await db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(and(eq(ingredients.userId, userId), eq(ingredients.name, name)));
  if (row === undefined) throw new Error(`없는 재료: ${name}`);
  return row.id;
}

/** 그 끼니(meal)의 그 이름 레시피 id. 시드의 같은 이름 세 쌍(등심·목살 구이·차돌박이)은 끼니로 가린다. */
export async function recipeIdOf(
  db: Database,
  userId: UserId,
  name: string,
  meal: RecipeMeal = "lunch_dinner",
): Promise<number> {
  const [row] = await db
    .select({ id: recipes.id })
    .from(recipes)
    .where(
      and(
        eq(recipes.userId, userId),
        eq(recipes.name, name),
        eq(recipes.meal, meal),
      ),
    );
  if (row === undefined) throw new Error(`없는 레시피: ${name} (${meal})`);
  return row.id;
}

/** 간장 시험 값: 100 g(ml)당 53 kcal, 단백질 7.9, 탄수 6.1, 지방 0.1 (화면 명세(v3) 58.3-3 예). */
export const SOY_NUTRITION = { kcal: 53, proteinG: 7.9, carbG: 6.1, fatG: 0.1 };

/** 사용자 재료를 하나 넣는다 (영양 값이 있으면 넷 다). */
export async function insertIngredient(
  db: Database,
  userId: UserId,
  values: {
    name: string;
    unit: IngredientUnit | null;
    isStaple?: boolean;
    nutrition?: typeof SOY_NUTRITION | null;
    packSize?: number[] | null;
  },
): Promise<number> {
  const nutrition = values.nutrition ?? null;
  const [row] = await db
    .insert(ingredients)
    .values({
      userId,
      name: values.name,
      category: "veg_seasoning",
      unit: values.unit,
      isStaple: values.isStaple ?? false,
      coupangQuery: values.name,
      packSize: values.packSize ?? null,
      nutritionKcal: nutrition?.kcal ?? null,
      nutritionProteinG: nutrition?.proteinG ?? null,
      nutritionCarbG: nutrition?.carbG ?? null,
      nutritionFatG: nutrition?.fatG ?? null,
      nutritionSource: nutrition === null ? null : "시험 값",
    })
    .returning({ id: ingredients.id });
  if (row === undefined) throw new Error("재료를 넣지 못했다");
  return row.id;
}

/** 레시피에 재료 줄 하나를 더한다 (레시피 저장 검사를 거치지 않는 준비). */
export async function insertLine(
  db: Database,
  recipeId: number,
  ingredientId: number,
  amount: number | null,
): Promise<void> {
  await db.insert(recipeIngredients).values({ recipeId, ingredientId, amount });
}

/** 레시피의 저장 영양 값과 추정 표시. */
export async function recipeValues(db: Database, recipeId: number) {
  const [row] = await db
    .select({
      kcal: recipes.kcal,
      proteinG: recipes.proteinG,
      carbG: recipes.carbG,
      fatG: recipes.fatG,
      carbFatEstimated: recipes.carbFatEstimated,
    })
    .from(recipes)
    .where(eq(recipes.id, recipeId));
  if (row === undefined) throw new Error(`없는 레시피 id ${recipeId}`);
  return row;
}

/** 레시피의 재료 줄 전부 (재료 id순). */
export async function linesOf(db: Database, recipeId: number) {
  return db
    .select({
      ingredientId: recipeIngredients.ingredientId,
      amount: recipeIngredients.amount,
      previousAmount: recipeIngredients.previousAmount,
      previousUnit: recipeIngredients.previousUnit,
    })
    .from(recipeIngredients)
    .where(eq(recipeIngredients.recipeId, recipeId))
    .orderBy(recipeIngredients.ingredientId);
}
