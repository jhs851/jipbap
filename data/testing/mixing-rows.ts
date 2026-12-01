/**
 * 두 사용자 섞임 검사(app/api/mixing-*.test.ts)가 "X의 줄이 그대로인가"를 보려고 읽는 줄 (v3 B3-10).
 * app/ 아래 테스트는 린트 규칙상 db/를 import하지 못해 이 파일이 대신 읽는다. 테스트 파일에서만 쓴다.
 */
import { eq } from "drizzle-orm";
import {
  ingredientCoupangProducts,
  ingredients,
  recipeIdempotencyKeys,
} from "../../db/schema.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";

type Db = TestDatabase["db"];

/** 재료 한 줄 전체. 없으면 undefined. */
export async function readIngredientRow(db: Db, id: number) {
  const [row] = await db
    .select()
    .from(ingredients)
    .where(eq(ingredients.id, id));
  return row;
}

/** 그 재료에 저장된 쿠팡 상품 줄 (0개나 1개). */
export function readCoupangProductRows(db: Db, ingredientId: number) {
  return db
    .select()
    .from(ingredientCoupangProducts)
    .where(eq(ingredientCoupangProducts.ingredientId, ingredientId));
}

/** 그 중복 방지 키를 가진 사람들. */
export async function readIdempotencyKeyOwners(
  db: Db,
  key: string,
): Promise<(string | null)[]> {
  const rows = await db
    .select({ userId: recipeIdempotencyKeys.userId })
    .from(recipeIdempotencyKeys)
    .where(eq(recipeIdempotencyKeys.key, key));
  return rows.map((row) => row.userId);
}
