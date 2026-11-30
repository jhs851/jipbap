/**
 * 쿠팡 상품 화면의 "장바구니 담기" 단추와 담은 뒤의 확인 ("모두 담기" F2-41, design-v2 20.13-3).
 * 확장이 쿠팡의 단추를 누르는 코드는 이 파일의 pressCartButton 하나뿐이다 (src/no-page-clicks.test.ts가 지킨다).
 * 부르는 곳은 "모두 담기" 흐름(src/content/cart-step.ts) 하나다. 품목 하나를 눌러 여는 동작(F2-29·F2-39)은 누르지 않는다.
 *
 * 쿠팡 PC 상품 화면 (2026-11-30 심바 PC에서 받은 HTML):
 * - 담기 단추: `<button class="prod-cart-btn twc-flex-1 …" data-gaclick="{…"eventCategory":"addCartButton"…}">장바구니 담기</button>`
 *   `twc-` 유틸 클래스는 바뀌기 쉬워 쓰지 않는다. **글자가 정확히 "장바구니 담기"인 button**으로 찾고,
 *   그런 단추가 정확히 하나일 때만 누른다. 없거나 둘 이상이거나 누를 수 없으면(disabled) 누르지 않는다.
 *   `prod-cart-btn` 클래스·`addCartButton`은 보조 표시로 테스트 가짜 페이지에만 두고, 찾는 데는 쓰지 않는다 (글자가 같은데 클래스가 바뀌어도 찾게).
 * - 담은 직후: 담기 단추 위에 말풍선이 뜬다. 문구 "상품이 장바구니에 담겼습니다.", 그 아래 "장바구니 바로가기 >", 오른쪽 위 ×.
 *   말풍선의 HTML은 받지 못해, 누른 뒤 정해진 시간 안에 **그 문구가 보이는 요소**가 문서에 생기는지로 확인한다.
 *   누르기 전부터 보이던 요소는 세지 않는다. "장바구니 바로가기"와 ×는 누르지 않는다 (다음 품목 화면으로 옮기면 사라진다).
 * - "바로 구매"·옵션·쿠폰·수량 +/− 단추는 찾지도 누르지도 않는다.
 */

export const CART_BUTTON_TEXT = "장바구니 담기";
export const CART_ADDED_TEXT = "상품이 장바구니에 담겼습니다";

export type CartButtonSearch =
  | { kind: "one"; button: HTMLButtonElement }
  | { kind: "none" }
  | { kind: "many" }
  | { kind: "disabled" };

export function findCartButton(root: ParentNode): CartButtonSearch {
  const buttons = Array.from(root.querySelectorAll("button")).filter(
    (button) => button.textContent?.trim() === CART_BUTTON_TEXT,
  );
  if (buttons.length === 0) return { kind: "none" };
  if (buttons.length > 1) return { kind: "many" };
  const [button] = buttons;
  if (button === undefined) return { kind: "none" };
  if (button.disabled || button.getAttribute("aria-disabled") === "true") {
    return { kind: "disabled" };
  }
  return { kind: "one", button };
}

/** 쿠팡의 단추를 누르는 유일한 곳. findCartButton이 고른 "장바구니 담기"만 받는다 */
export function pressCartButton(
  found: Extract<CartButtonSearch, { kind: "one" }>,
): void {
  found.button.click();
}

function isShown(element: Element): boolean {
  // checkVisibility: 화면에 그려지는가 (display:none·visibility:hidden·content-visibility). Chrome 121+
  return typeof element.checkVisibility === "function"
    ? element.checkVisibility({ visibilityProperty: true })
    : true;
}

/** 문구가 든 글자의 부모 요소 중 보이는 것. 우리 목록(그림자 DOM 안)은 TreeWalker가 들어가지 않는다 */
function shownAddedTextElements(doc: Document): Set<Element> {
  const found = new Set<Element>();
  if (doc.body === null) return found;
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (
      parent !== null &&
      node.textContent?.includes(CART_ADDED_TEXT) &&
      isShown(parent)
    ) {
      found.add(parent);
    }
  }
  return found;
}

export type CartConfirmationWatch = {
  /** 시간 안에 새로 보이면 true. 한 번만 부른다 */
  wait: (timeoutMs: number) => Promise<boolean>;
};

/** 누르기 직전에 시작한다: 지금 보이는 확인 문구는 빼고, 그 뒤에 새로 보이는 것만 센다 */
export function watchCartConfirmation(doc: Document): CartConfirmationWatch {
  const before = shownAddedTextElements(doc);
  const appeared = () =>
    Array.from(shownAddedTextElements(doc)).some((el) => !before.has(el));
  return {
    wait: (timeoutMs) =>
      new Promise((resolve) => {
        let done = false;
        const end = (result: boolean) => {
          if (done) return;
          done = true;
          observer.disconnect();
          clearTimeout(timer);
          resolve(result);
        };
        const observer = new MutationObserver(() => {
          if (appeared()) end(true);
        });
        observer.observe(doc.documentElement, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
        });
        const timer = setTimeout(() => end(appeared()), timeoutMs);
        if (appeared()) end(true);
      }),
  };
}
