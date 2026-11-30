import "server-only";

/**
 * 재료 하나의 쿠팡 검색어 고치기 (B2-29 6번, SPEC 6장-3). 서버 전용이다.
 * 레시피 폼의 "기존 재료 줄 검색어 고치기"(B2-07 6번)와 같은 규칙이다: 앞뒤 공백을 떼고, 비우면 재료 이름이 검색어다.
 * 이 재료를 쓰는 모든 확정 식단의 장보기 링크에 바로 쓰인다.
 */
import { eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { ingredients } from "../db/schema.ts";
import type { SetIngredientQueryResult } from "../domain/assistant-settings-action.ts";

export async function setIngredientCoupangQuery(
  input: unknown,
  db: Database = getDb(),
): Promise<SetIngredientQueryResult> {
  const raw =
    typeof input === "object" && input !== null
      ? (input as Record<string, unknown>)
      : {};
  const { ingredientId, coupangQuery } = raw;
  if (
    typeof ingredientId !== "number" ||
    !Number.isSafeInteger(ingredientId) ||
    ingredientId <= 0 ||
    typeof coupangQuery !== "string"
  ) {
    return { ok: false, reason: "invalid_input" };
  }
  const [row] = await db
    .select({ name: ingredients.name })
    .from(ingredients)
    .where(eq(ingredients.id, ingredientId));
  if (row === undefined) return { ok: false, reason: "unknown_ingredient" };
  const query = coupangQuery.trim() === "" ? row.name : coupangQuery.trim();
  await db
    .update(ingredients)
    .set({ coupangQuery: query })
    .where(eq(ingredients.id, ingredientId));
  return { ok: true, coupangQuery: query };
}
