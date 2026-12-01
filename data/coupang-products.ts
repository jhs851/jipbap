import "server-only";

/**
 * 재료별 쿠팡 상품의 저장과 지우기 (B2-23, v2 Q20 B). 서버 전용이다.
 *
 * - 부르는 곳은 쿠팡 PC 확장의 서비스 워커뿐이다 (Q-EXT4: 앱에서는 저장하지 않는다). 잠금은 없다 (Q-EXT6).
 * - 읽기는 따로 없다. 장보기 읽기(data/shopping-list.ts)가 품목마다 상품과 채울 수량을 함께 돌려준다.
 * - 테스트는 db에 메모리 DB를 넘긴다. 앱에서는 생략한다.
 * - 사용자별 (v3 B3-10): 첫 인자는 요청의 주인이다. 상품 표에는 주인 칸이 없고 재료를 거쳐 거른다.
 *   다른 사람의 재료 번호는 unknown_ingredient다 (없는 재료와 같다).
 */
import { and, eq } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { ingredientCoupangProducts, ingredients } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  isValidUnitAmount,
  normalizeCoupangProductUrl,
  type RemoveCoupangProductResult,
  type SaveCoupangProductResult,
} from "../domain/coupang-product.ts";

function readIngredientId(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) return null;
  return value > 0 ? value : null;
}

/** 그 사람의 그 재료를 잡아 둔다. 확인과 저장 사이에 재료가 지워지지 않게 한다. 없거나 다른 사람의 것이면 undefined. */
async function lockIngredient(
  tx: Database,
  userId: UserId,
  ingredientId: number,
) {
  const [ingredient] = await tx
    .select({ id: ingredients.id, unit: ingredients.unit })
    .from(ingredients)
    .where(
      and(eq(ingredients.id, ingredientId), eq(ingredients.userId, userId)),
    )
    .for("share");
  return ingredient;
}

/**
 * 재료의 쿠팡 상품을 저장한다. 이미 있으면 바꾼다 (B2-23 1·4번). input은 { ingredientId, url, unitAmount }다.
 *
 * 검사 순서와 거절 사유:
 * 1. 입력이 객체가 아니거나 ingredientId가 양의 정수가 아님 → invalid_input
 * 2. url이 쿠팡 상품 주소가 아님(검색 주소, 다른 사이트, 빈 값, 문자열이 아님) → invalid_product_url (2번)
 * 3. unitAmount가 숫자도 null도 아님(문자열 "500" 포함) → invalid_unit_amount
 * 4. 그런 재료가 없음 → unknown_ingredient
 * 5. 단위가 있는 재료: unitAmount가 0보다 크고 99,999.99 이하, 소수 두 자리까지가 아님(null 포함) → invalid_unit_amount (3·6번)
 *    단위가 없는 재료(김치 등): unitAmount가 null이 아니면 invalid_unit_amount. 적을 단위가 없고 채울 수량도 없다.
 *
 * 상시 재고 품목도 저장한다 (5번). 주소는 맞춘 모양으로 저장하고 그 값을 돌려준다 (6번, domain/coupang-product.ts).
 */
export async function saveCoupangProduct(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<SaveCoupangProductResult> {
  if (typeof input !== "object" || input === null) {
    return { ok: false, reason: "invalid_input" };
  }
  const fields = input as Record<string, unknown>;
  const ingredientId = readIngredientId(fields.ingredientId);
  if (ingredientId === null) return { ok: false, reason: "invalid_input" };
  const url = normalizeCoupangProductUrl(fields.url);
  if (url === null) return { ok: false, reason: "invalid_product_url" };
  const { unitAmount } = fields;
  if (unitAmount !== null && typeof unitAmount !== "number") {
    return { ok: false, reason: "invalid_unit_amount" };
  }

  return db.transaction(async (tx) => {
    const ingredient = await lockIngredient(tx, userId, ingredientId);
    if (ingredient === undefined) {
      return { ok: false, reason: "unknown_ingredient" };
    }
    const amountOk =
      ingredient.unit === null
        ? unitAmount === null
        : isValidUnitAmount(unitAmount);
    if (!amountOk) return { ok: false, reason: "invalid_unit_amount" };

    const product = { url, unitAmount };
    await tx
      .insert(ingredientCoupangProducts)
      .values({ ingredientId, ...product })
      .onConflictDoUpdate({
        target: ingredientCoupangProducts.ingredientId,
        set: { ...product, updatedAt: new Date() },
      });
    return { ok: true, product };
  });
}

/**
 * 재료의 쿠팡 상품을 지운다 (B2-23 4번). 지운 뒤 장보기에는 검색 주소만 온다. input은 { ingredientId }다.
 * 저장한 상품이 없던 재료도 ok다 (같은 요청을 두 번 보내도 결과가 같다). 그런 재료가 없으면 unknown_ingredient.
 */
export async function removeCoupangProduct(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<RemoveCoupangProductResult> {
  if (typeof input !== "object" || input === null) {
    return { ok: false, reason: "invalid_input" };
  }
  const ingredientId = readIngredientId(
    (input as Record<string, unknown>).ingredientId,
  );
  if (ingredientId === null) return { ok: false, reason: "invalid_input" };

  return db.transaction(async (tx) => {
    const ingredient = await lockIngredient(tx, userId, ingredientId);
    if (ingredient === undefined) {
      return { ok: false, reason: "unknown_ingredient" };
    }
    await tx
      .delete(ingredientCoupangProducts)
      .where(eq(ingredientCoupangProducts.ingredientId, ingredientId));
    return { ok: true };
  });
}
