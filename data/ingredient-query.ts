import "server-only";

/**
 * 재료 하나의 쿠팡 검색어 고치기 (B2-29 6번, SPEC 6장-3). 서버 전용이다.
 * 레시피 폼의 "기존 재료 줄 검색어 고치기"(B2-07 6번)와 같은 규칙이다: 앞뒤 공백을 떼고, 비우면 재료 이름이 검색어다.
 * 이 재료를 쓰는 모든 확정 식단의 장보기 링크에 바로 쓰인다.
 * 사용자별 (v3 B3-10): 그 사람의 재료만 고친다. 다른 사람의 재료 번호는 unknown_ingredient다.
 */
import { and, eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { ingredients } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import type { SetIngredientQueryResult } from "../domain/assistant-settings-action.ts";

export async function setIngredientCoupangQuery(
  userId: UserId,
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
    .where(
      and(eq(ingredients.id, ingredientId), eq(ingredients.userId, userId)),
    );
  if (row === undefined) return { ok: false, reason: "unknown_ingredient" };
  const query = coupangQuery.trim() === "" ? row.name : coupangQuery.trim();
  await db
    .update(ingredients)
    .set({ coupangQuery: query })
    .where(
      and(eq(ingredients.id, ingredientId), eq(ingredients.userId, userId)),
    );
  return { ok: true, coupangQuery: query };
}
