/**
 * 품목 줄의 둘째 줄: 누르면 무엇이 열리는지 (design-v2 20.4 표). 저장한 상품과 검색은 첫 낱말로 가른다 (색으로 가르지 않는다).
 */
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import type { CartMark } from "../cart-targets.ts";
import { formatAmount, searchQueryOf } from "./shopping-format.ts";

/** 화면 글 (가운뎃점) */
export function secondLineOf(item: ShoppingItemView): string {
  const product = item.coupangProduct;
  if (product === null) return `검색: ${searchQueryOf(item.coupangUrl)}`;
  if (
    item.kind === "quantity" &&
    product.unitAmount !== null &&
    product.fillQuantity !== null
  ) {
    return `저장한 상품 · 1개 ${formatAmount(product.unitAmount, item.unit)} · ${product.fillQuantity}개 채움`;
  }
  // 분량 없는 살 것은 1개의 양을 적지 않는다 (design-v3 40.5): 수량 칸에 1을 채운다
  if (item.kind === "no_amount" && product.fillQuantity !== null) {
    return `저장한 상품 · ${product.fillQuantity}개 채움`;
  }
  return "저장한 상품 · 수량은 직접";
}

/** "모두 담기"로 담은 표시 (20.13-3): 담음 / 확인 필요 */
export const CART_MARK_LABELS: Record<CartMark, string> = {
  added: "담음",
  unconfirmed: "확인 필요",
};

/**
 * 줄의 접근성 이름 (20.4): 가운뎃점은 쉼표로 (1.13).
 * 담음 표시가 있으면 열어봄보다 앞에 오고, 담음이면 열어봄은 빠진다 (20.13-3 "둘 다면 담음만").
 */
export function rowLabelOf(
  item: ShoppingItemView,
  amount: string | null,
  opened: boolean,
  cartMark: CartMark | null = null,
): string {
  const second = secondLineOf(item)
    .replace("검색: ", "검색 ")
    .replaceAll(" · ", ", ");
  return [
    `${item.name} ${amount ?? "재고 확인"}`,
    second,
    ...(cartMark === null ? [] : [CART_MARK_LABELS[cartMark]]),
    ...(opened && cartMark !== "added" ? ["열어봄"] : []),
    "쿠팡에서 열기",
  ].join(", ");
}
