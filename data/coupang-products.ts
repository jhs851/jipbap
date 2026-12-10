import "server-only";

/**
 * 재료별 쿠팡 상품의 저장과 지우기 (B2-23, v2 Q20 B). 서버 전용이다.
 *
 * - 부르는 곳은 쿠팡 PC 확장의 서비스 워커와 앱 웹뷰 저장(묶음 라 F3-51, 394행 ①)이다. 잠금은 없다 (Q-EXT6).
 * - 상품 이름 (B3-55): 앱 웹뷰는 저장 때 이름을 함께 보낸다. 이름 없는 줄(PC, 옛 줄)은 앱이 처음 담을 때 이름을 기억한다(A-1).
 * - 자동 담기 권한은 보지 않는다: 저장·지우기·이름 기억은 쿠팡 화면을 누르는 일이 아니다(docs/api-v3.md 12.6).
 * - 읽기는 따로 없다. 장보기 읽기(data/shopping-list.ts)가 품목마다 상품과 채울 수량을 함께 돌려준다.
 * - 테스트는 db에 메모리 DB를 넘긴다. 앱에서는 생략한다.
 * - 사용자별 (v3 B3-10): 첫 인자는 요청의 주인이다. 상품 표에는 주인 칸이 없고 재료를 거쳐 거른다.
 *   다른 사람의 재료 번호는 unknown_ingredient다 (없는 재료와 같다).
 */
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { ingredientCoupangProducts, ingredients } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  isValidUnitAmount,
  normalizeCoupangProductName,
  normalizeCoupangProductUrl,
  type RememberCoupangProductNameResult,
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

/** 본문의 productName: 없거나 null이면 "이름 없음"(PC 확장의 모양), 그 밖에는 맞춘 이름 또는 받을 수 없음(invalid). */
function readProductName(
  value: unknown,
): { kind: "absent" } | { kind: "name"; name: string } | { kind: "invalid" } {
  if (value === undefined || value === null) return { kind: "absent" };
  const name = normalizeCoupangProductName(value);
  return name === null ? { kind: "invalid" } : { kind: "name", name };
}

/**
 * 재료의 쿠팡 상품을 저장한다. 이미 있으면 바꾼다 (B2-23 1·4번). input은 { ingredientId, url, unitAmount, productName? }다.
 *
 * 검사 순서와 거절 사유:
 * 1. 입력이 객체가 아니거나 ingredientId가 양의 정수가 아님 → invalid_input
 * 2. url이 쿠팡 상품 주소가 아님(검색 주소, 다른 사이트, 빈 값, 문자열이 아님) → invalid_product_url (2번)
 * 3. unitAmount가 숫자도 null도 아님(문자열 "500" 포함) → invalid_unit_amount
 * 4. productName이 있는데(없음·null이 아님) 받을 수 없음(문자열 아님, 빈 값, 300자 초과, 제어 문자) → invalid_product_name (B3-55 1번)
 * 5. 그런 재료가 없음 → unknown_ingredient
 * 6. 단위가 있는 재료: unitAmount가 0보다 크고 99,999.99 이하, 소수 두 자리까지가 아님(null 포함) → invalid_unit_amount (3·6번)
 *    단위가 없는 재료(김치 등): unitAmount가 null이 아니면 invalid_unit_amount. 적을 단위가 없고 채울 수량도 없다.
 *
 * 상시 재고 품목도 저장한다 (5번). 주소는 맞춘 모양으로 저장하고 그 값을 돌려준다 (6번, domain/coupang-product.ts).
 * 상품 이름 (B3-55): 보낸 이름은 맞춘 모양으로 저장한다. 이름 없이 저장하면(PC 확장) 저장한 주소가 같을 때는 이미 있는 이름을 두고,
 * 주소가 다르면(다른 상품) null로 한다 — 이름은 그 주소 상품의 이름이어야 열린 상품 확인(F3-50)이 맞다.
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
  const sentName = readProductName(fields.productName);
  if (sentName.kind === "invalid") {
    return { ok: false, reason: "invalid_product_name" };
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

    const productName =
      sentName.kind === "name"
        ? sentName.name
        : await keptNameOf(tx, ingredientId, url);
    const product = { url, unitAmount, productName };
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

/** 이름 없이 저장할 때 남길 이름: 저장한 주소가 같으면 그 줄의 이름, 아니면(없음·다른 상품) null. */
async function keptNameOf(
  tx: Database,
  ingredientId: number,
  url: string,
): Promise<string | null> {
  const [saved] = await tx
    .select({
      url: ingredientCoupangProducts.url,
      productName: ingredientCoupangProducts.productName,
    })
    .from(ingredientCoupangProducts)
    .where(eq(ingredientCoupangProducts.ingredientId, ingredientId));
  return saved?.url === url ? saved.productName : null;
}

/**
 * 이름 없이 저장된 상품에 이름을 적는다 (B3-55 3번, A-1, docs/api-v3.md 12.4). input은 { ingredientId, url, productName }이다.
 * 앱 웹뷰 "모두 담기"가 이름 없는 상품을 처음 담을 때 열린 상품 이름을 기억한다(F3-50 5번).
 *
 * 검사 순서와 거절 사유: ingredientId → invalid_input, url → invalid_product_url, productName(꼭 있어야 함) → invalid_product_name,
 * 그런 재료가 없음(다른 사람의 재료 포함) → unknown_ingredient.
 * 적는 조건: 그 재료에 저장한 상품이 있고, 저장한 주소가 보낸 주소(맞춘 모양)와 같고, 이름이 null일 때만. 주소·1개의 양·저장 시각은 바꾸지 않는다.
 * 조건이 맞지 않으면(이미 이름 있음, 저장한 상품 없음, 그사이 다른 상품으로 바뀜) 아무것도 바꾸지 않고 remembered: false다.
 */
export async function rememberCoupangProductName(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
): Promise<RememberCoupangProductNameResult> {
  if (typeof input !== "object" || input === null) {
    return { ok: false, reason: "invalid_input" };
  }
  const fields = input as Record<string, unknown>;
  const ingredientId = readIngredientId(fields.ingredientId);
  if (ingredientId === null) return { ok: false, reason: "invalid_input" };
  const url = normalizeCoupangProductUrl(fields.url);
  if (url === null) return { ok: false, reason: "invalid_product_url" };
  const productName = normalizeCoupangProductName(fields.productName);
  if (productName === null) {
    return { ok: false, reason: "invalid_product_name" };
  }

  return db.transaction(async (tx) => {
    const ingredient = await lockIngredient(tx, userId, ingredientId);
    if (ingredient === undefined) {
      return { ok: false, reason: "unknown_ingredient" };
    }
    const updated = await tx
      .update(ingredientCoupangProducts)
      .set({ productName })
      .where(
        and(
          eq(ingredientCoupangProducts.ingredientId, ingredientId),
          eq(ingredientCoupangProducts.url, url),
          isNull(ingredientCoupangProducts.productName),
        ),
      )
      .returning({ ingredientId: ingredientCoupangProducts.ingredientId });
    return { ok: true, remembered: updated.length === 1 };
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
