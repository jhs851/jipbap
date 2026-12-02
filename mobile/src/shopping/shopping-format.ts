/**
 * 장보기 화면의 표시용 글자 (docs/design-v2.md 3.3 = v1 docs/design.md 3.3·1.11). 값은 서버가 준 그대로 쓰고 다시 계산하지 않는다.
 * 판 표기인지는 재료 이름이 아니라 `purchase.packs`가 있는지로만 가른다.
 */
import type {
  IngredientCategory,
  IngredientUnit,
} from "../../../domain/ingredient.ts";
import type { Purchase } from "../../../domain/purchase.ts";
import type { ShoppingUsage } from "../../../domain/shopping-breakdown.ts";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { formatNumber, SLOT_LABELS, WEEKDAY_SHORT } from "../plan/plan-format";

/** 분량 없는 살 것 줄 (design-v3 40.4): 집에 있음 칸 오른쪽 글자, 살 목록 둘째 줄의 앞 */
export const NO_AMOUNT = "분량 없음";
export const NO_AMOUNT_LINE = "분량 없음 · 상시 재고에서 뺀 재료";

export const CATEGORY_LABELS: Record<IngredientCategory, string> = {
  protein: "단백질",
  carb: "탄수화물",
  veg_seasoning: "채소·양념",
};

/** 소수는 필요한 자리까지만 (`3.5모`). 서버 값은 소수 둘째 자리까지다 */
function formatDecimal(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const [whole = "0", fraction] = String(rounded).split(".");
  const grouped = formatNumber(Number(whole));
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

/** 수량: g·ml만 띄운다 (`530 g`, `90 ml`, `4모`, `12개`, `20쪽`. ml은 리터로 바꾸지 않는다, design-v3 41.4) */
export function formatAmount(amount: number, unit: IngredientUnit): string {
  const number = formatDecimal(amount);
  return unit === "g" || unit === "ml"
    ? `${number} ${unit}`
    : `${number}${unit}`;
}

/** 살 양: 판이 있으면 `10구 1판 + 15구 1판`, 없으면 수량 */
export function formatPurchase(
  purchase: Purchase,
  unit: IngredientUnit,
): string {
  if (purchase.packs === null) return formatAmount(purchase.amount, unit);
  return purchase.packs
    .map((pack) => `${pack.size}구 ${pack.count}판`)
    .join(" + ");
}

/** 필요량 줄: 필요량과 구매량이 다를 때만 (`필요 3.5모 → 4모 구매`) */
export function neededLineOf(
  neededAmount: number,
  purchase: Purchase,
  unit: IngredientUnit,
): string | null {
  if (neededAmount === purchase.amount) return null;
  return `필요 ${formatAmount(neededAmount, unit)} → ${formatPurchase(purchase, unit)} 구매`;
}

/** 합산 내역 한 줄: `월 저녁 · 돼지 목살 구이 + 밥 · 200 g`. 두 끼 레시피면 `… + 밥 · 두 끼 · 260 g`. 분량이 없으면 끝의 분량을 뺀다 */
export function formatUsage(
  usage: ShoppingUsage,
  unit: IngredientUnit | null,
): string {
  // 두 끼 레시피(처음 끼니)의 줄은 메뉴 이름 뒤 `두 끼` (design-v3 38.7)
  const meal = `${WEEKDAY_SHORT[usage.weekday]} ${SLOT_LABELS[usage.slot]} · ${usage.recipeName}${usage.twoMeals === true ? " · 두 끼" : ""}`;
  if (usage.amount === null || unit === null) return meal;
  return `${meal} · ${formatAmount(usage.amount, unit)}`;
}

/**
 * 저장한 상품 버튼의 VoiceOver 힌트 뒷부분 (v2 3.10: 버튼 아래 글자 줄과 같은 뜻).
 * 담을 수가 있으면 `1개 담으면 됩니다`, 없으면(재고 확인 품목 등) `수량은 직접 정합니다`.
 */
export function savedProductHintOf(item: ShoppingItemView): string {
  return savedProductFillOf(item) ?? "수량은 직접 정합니다";
}

/** 저장한 상품에 담을 수: `1개 담으면 됩니다`. 재고 확인 품목처럼 서버가 수를 주지 않으면 null (22.3, B2-34) */
export function savedProductFillOf(item: ShoppingItemView): string | null {
  const fill = item.coupangProduct?.fillQuantity ?? null;
  return fill === null ? null : `${formatNumber(fill)}개 담으면 됩니다`;
}

/**
 * 저장한 상품 버튼 아래 안내 (22.3): `저장한 상품 1개 500 g · 1개 담으면 됩니다`.
 * 1개의 양이나 담을 수를 서버가 주지 않으면(재고 확인 품목 등) `저장한 상품 · 수량은 직접`.
 */
export function savedProductLineOf(item: ShoppingItemView): string {
  const unitAmount = item.coupangProduct?.unitAmount ?? null;
  const fill = savedProductFillOf(item);
  // 분량 없는 살 것: 1개의 양이 없으므로 `저장한 상품 · 1개 담으면 됩니다` (design-v3 40.4, v2 3.10)
  if (item.kind === "no_amount" && fill !== null) {
    return `저장한 상품 · ${fill}`;
  }
  if (item.kind !== "quantity" || unitAmount === null || fill === null) {
    return "저장한 상품 · 수량은 직접";
  }
  return `저장한 상품 1개 ${formatAmount(unitAmount, item.unit)} · ${fill}`;
}
