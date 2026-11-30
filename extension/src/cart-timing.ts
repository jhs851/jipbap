/**
 * "모두 담기"(F2-41)의 기다림 시간. 값과 근거는 docs/stack-v2.md E.11 "품목 사이 간격"에 적었다. 바꾸면 그 표도 고친다.
 *
 * 사람이 상품 화면을 보고 수량을 확인한 뒤 담기를 누르는 정도로 둔다 (자동화 감지 위험을 줄이려고, F2-41 8번).
 * 늘 같은 간격이면 기계처럼 보이기 쉬워 범위 안에서 고르게 뽑는다.
 */

/** 수량을 채운 뒤 "장바구니 담기"를 누르기 전 (다시 읽기도 이때 한다) */
export const CART_BEFORE_CLICK_MS = { min: 800, max: 1_500 } as const;

/** 담겼다고 확인한 뒤 다음 품목 화면을 열기 전 */
export const CART_BETWEEN_ITEMS_MS = { min: 2_500, max: 4_500 } as const;

/** 수량 칸이 그려지기를 기다리는 시간 (F2-39와 같다) */
export const CART_FILL_TIMEOUT_MS = 5_000;

/** 넣은 수량을 처음 다시 읽기까지 (F2-39와 같다) */
export const CART_FILL_SETTLE_MS = 300;

/** "장바구니 담기"를 누른 뒤 "상품이 장바구니에 담겼습니다"가 보이기를 기다리는 시간 (심바 PC에서 놓친 뒤 8초에서 늘림) */
export const CART_CONFIRM_TIMEOUT_MS = 12_000;

/** 묶음 옵션을 누른 뒤 다시 읽기까지 (쿠팡이 화면을 다시 그릴 시간) */
export const CART_BUNDLE_SETTLE_MS = 800;

/** 상품 화면으로 옮긴 뒤 그 화면의 목록이 일을 받아 가기를 기다리는 시간. 넘으면 "상품 화면이 열리지 않았습니다" */
export const CART_NAVIGATION_TIMEOUT_MS = 20_000;

/** 한 품목을 채우고 담는 동안(또는 간격 동안) 소식이 없으면 탭을 떠난 것으로 본다 */
export const CART_STEP_TIMEOUT_MS = 30_000;

/** 범위 안의 수 하나 (random은 0 이상 1 미만) */
export function pickDelay(
  range: { min: number; max: number },
  random: () => number,
): number {
  return Math.round(range.min + (range.max - range.min) * random());
}
