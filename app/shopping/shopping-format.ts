/**
 * 장보기 화면의 표시용 글자 (docs/design.md 1.11, 3.3). 값은 be가 준 그대로 쓰고 다시 계산하지 않는다.
 * 판 표기인지는 재료 이름이 아니라 `purchase.packs`가 있는지로만 가른다 (3.3).
 */
import type { IngredientUnit } from "@/domain/ingredient";
import type { Purchase } from "@/domain/purchase";
import type { ShoppingUsage } from "@/domain/shopping-breakdown";
import { SLOT_LABELS, WEEKDAY_SHORT } from "../(plan)/plan-format";

// 소수는 필요한 자리까지만 (`3.5모`). be가 주는 값은 소수 둘째 자리까지다 (docs/api.md 16장)
const amountFormat = new Intl.NumberFormat("ko-KR", {
  maximumFractionDigits: 2,
});

/** 수량: g만 띄운다 (`530 g`, `4모`, `12개`, `20쪽`) */
export function formatAmount(amount: number, unit: IngredientUnit) {
  const number = amountFormat.format(amount);
  return unit === "g" ? `${number} g` : `${number}${unit}`;
}

/** 첫 줄의 살 양: 판이 있으면 `10구 1판 + 15구 1판`, 없으면 수량 */
export function formatPurchase(purchase: Purchase, unit: IngredientUnit) {
  if (purchase.packs === null) return formatAmount(purchase.amount, unit);
  return purchase.packs
    .map((pack) => `${pack.size}구 ${pack.count}판`)
    .join(" + ");
}

/** 필요량 줄을 보일지: 필요량과 구매량이 다를 때만 (3.3) */
export function hasNeededLine(neededAmount: number, purchase: Purchase) {
  return neededAmount !== purchase.amount;
}

/** 합산 내역 한 줄: `월 저녁 · 돼지 목살 구이 + 밥 · 200 g`. 분량이 없으면 끝의 분량을 뺀다 */
export function formatUsage(usage: ShoppingUsage, unit: IngredientUnit | null) {
  const meal = `${WEEKDAY_SHORT[usage.weekday]} ${SLOT_LABELS[usage.slot]} · ${usage.recipeName}`;
  if (usage.amount === null || unit === null) return meal;
  return `${meal} · ${formatAmount(usage.amount, unit)}`;
}
