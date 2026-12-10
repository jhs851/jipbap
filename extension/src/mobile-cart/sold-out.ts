/**
 * 품절 화면 읽기 (심바 2026-12-11, 15/15 실기기: 재고 없는 상품에서 "모두 담기" 회 전체가 멈췄다). 읽기만 하고 누르지 않는다.
 *
 * 판정 (심바가 실기기 쿠팡 모바일 상품 화면에서 본 것): 평소 화면은 아래쪽에 "장바구니 담기"와 구매 단추 둘이 있고,
 * 품절 화면은 그 자리에 **"재입고 알림신청"** 단추 하나만 있다. 두 조건이 함께 맞을 때만 품절이다.
 * - 담기·구매 단추 글자가 하나라도 보이면 품절이 아니다. 구매 단추 글자는 둘 다 본다: 심바가 본 "구매하기"와,
 *   받은 상품 화면 HTML(`~/jipbap-coupang-html/` g-open·egg-open)의 쿠팡 글자표에 있는 "바로구매"(`coupang.web.baa51a`).
 * - "재입고 알림신청"이 보여야 한다. 이미 알림을 신청한 사람은 같은 자리에 "재입고 알림신청 완료"(글자표 `coupang.web.687dc8`)가 보일 것으로
 *   보고 함께 받는다.
 * - 글자로만 본다. 이 단추들의 태그·클래스는 받은 품절 화면 HTML이 없어 **미확인**이라, 글자가 정확히 같은 **보이는** 요소를 찾는다
 *   (스크립트 안 글자표는 보이는 요소가 아니라 걸리지 않는다).
 * 접근 거부·로그인 요구·차단·판정할 수 없는 화면은 여기서 품절이 되지 않는다 — "재입고 알림신청"이 없으면 늘 false다.
 */
import { CART_BUTTON_TEXT } from "../content/add-to-cart.ts";
import { isShown } from "./visible-quantity.ts";

/** 품절 화면에서 담기 자리에 보이는 단추 글자 */
export const RESTOCK_TEXTS = ["재입고 알림신청", "재입고 알림신청 완료"];
/** 보이면 품절이 아닌 단추 글자 (담기·구매) */
export const BUY_TEXTS = [CART_BUTTON_TEXT, "구매하기", "바로구매"];

/** 글자(앞뒤 공백 뺌)가 그중 하나와 같고 보이는 요소가 있나 */
function hasShownText(root: ParentNode, texts: readonly string[]): boolean {
  return Array.from(root.querySelectorAll("button, a, [role='button']")).some(
    (element) =>
      texts.includes(element.textContent?.trim() ?? "") && isShown(element),
  );
}

/** 품절 화면인가: 담기·구매 단추 글자가 하나도 보이지 않고, "재입고 알림신청"이 보인다 */
export function isSoldOutPage(root: ParentNode): boolean {
  return !hasShownText(root, BUY_TEXTS) && hasShownText(root, RESTOCK_TEXTS);
}
