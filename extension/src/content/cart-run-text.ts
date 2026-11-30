/**
 * "모두 담기"의 화면 글 (design-v2 20.13-3). 문구는 명세의 굵은 글자 그대로다.
 * 빠지는 품목의 순서와 "집에 있음 {n}", 안내 문장은 저장하지 않은 품목이 있을 때만: 20.13-3 "F2-41에서 fe가 정한 것 확인" 1번.
 */
import type { CartBundle, CartExcluded, CartUnit } from "../cart-targets.ts";
import type {
  CartFailReason,
  CartRemainReason,
  CartRunView,
} from "../messages.ts";

export const CART_WARNING =
  '확장이 이 탭에서 쿠팡 상품 화면을 차례로 열고 수량을 채운 뒤 "장바구니 담기"를 누릅니다. 담는 동안 이 탭을 쓰지 마세요. 바로 구매나 결제는 누르지 않습니다.';

export function cartButtonLabel(count: number): string {
  return `모두 담기 (${count})`;
}

/** 대상이 0일 때 단추 아래 줄 */
export function cartEmptyReason(excluded: CartExcluded): string {
  return excluded.already > 0
    ? "오늘 담을 품목을 모두 담았습니다."
    : "상품을 저장한 품목이 없습니다. 품목의 … > 지금 보는 상품으로 저장을 먼저 해 주세요.";
}

export function cartConfirmTitle(count: number): string {
  return `장바구니에 ${count}개 품목을 담을까요?`;
}

/** 확인 상자의 줄: 필요한 수량만, 품목 단위로 (묶음이 있는지는 상품 화면을 열어야 안다, 20.13-3 "묶음 옵션") */
export function cartItemLine(
  name: string,
  quantity: number,
  unit: CartUnit,
): string {
  return `${name} · ${quantity}${unit}`;
}

/** 진행 상자·결과 목록의 수량: 실제 담는 모양. 묶음이면 "{2모} 묶음 {2}개" (k × n/k), 아니면 "{4}{모}" */
export function cartAmountText(
  quantity: number,
  unit: CartUnit,
  bundle: CartBundle | null,
): string {
  return bundle === null
    ? `${quantity}${unit}`
    : `${bundle.size}${bundle.unit} 묶음 ${quantity / bundle.size}개`;
}

/** 빠지는 품목 (0인 것은 적지 않는다). 없으면 null. withGuide: 누르기 전 확인에서만 저장하지 않은 품목 안내를 붙인다 */
export function cartExcludedLine(
  excluded: CartExcluded,
  withGuide: boolean,
): string | null {
  const parts = [
    ["재고 확인", excluded.stock],
    ["상품을 저장하지 않은 품목", excluded.noProduct],
    ["집에 있음", excluded.home],
    ["이미 담은 품목", excluded.already],
  ] as const;
  const listed = parts
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${label} ${count}`);
  if (listed.length === 0) return null;
  const guide =
    withGuide && excluded.noProduct > 0
      ? " 상품을 저장하지 않은 품목은 품목을 눌러 직접 담아 주세요."
      : "";
  return `빠지는 품목: ${listed.join(", ")}.${guide}`;
}

/** 진행 상자 첫 줄의 "{k} / {n}" (k는 1부터) */
export function cartProgressCount(run: CartRunView): string {
  return `${Math.min(run.index + 1, run.items.length)} / ${run.items.length}`;
}

export type CartTally = { added: number; failed: number; remaining: number };

export function cartTally(run: CartRunView): CartTally {
  const tally: CartTally = { added: 0, failed: 0, remaining: 0 };
  for (const item of run.items) {
    if (item.outcome?.kind === "added") tally.added += 1;
    else if (item.outcome?.kind === "failed") tally.failed += 1;
    else tally.remaining += 1;
  }
  return tally;
}

export function cartResultTitle(tally: CartTally): string {
  return [
    `${tally.added}개 담음`,
    ...(tally.failed > 0 ? [`${tally.failed}개 실패`] : []),
    ...(tally.remaining > 0 ? [`${tally.remaining}개 남음`] : []),
  ].join(" · ");
}

export function cartFailText(
  reason: CartFailReason,
  quantity: number,
  bundle: CartBundle | null = null,
): string {
  switch (reason) {
    case "not_opened":
      return "상품 화면이 열리지 않았습니다. 상품이 내려갔을 수 있습니다.";
    case "quantity_not_found":
      return "수량 칸을 찾지 못했습니다. 품절이거나 로그인이 필요할 수 있습니다.";
    case "quantity_mismatch":
      return `수량이 ${quantity}개로 들어가지 않아 담지 않았습니다.`;
    case "button_not_found":
      return "장바구니 담기 단추를 찾지 못해 담지 않았습니다. 품절이거나 로그인이 필요할 수 있습니다.";
    case "bundle_not_selected":
      return `${bundle === null ? `${quantity}개` : `${bundle.size}${bundle.unit}`} 묶음 옵션을 고르지 못해 담지 않았습니다. 옵션과 수량을 직접 골라 담아 주세요.`;
    case "unconfirmed":
      return "장바구니 담기를 눌렀지만 담겼는지 확인하지 못했습니다. 장바구니에서 확인해 주세요.";
  }
}

export function cartRemainText(reason: CartRemainReason): string {
  switch (reason) {
    case "after_failure":
      return "실패에서 멈춤";
    case "stopped":
      return "멈춤";
    case "tab_left":
      return "탭을 떠나 멈춤";
  }
}
