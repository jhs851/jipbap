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
 *   2026-12-01 심바 PC에서 받은 말풍선(Elements에서 손으로 옮김): `div.prod-order-notifier` > `svg.prod-order-notifier-close`
 *   + `p.prod-order-notifier-content`("상품이 장바구니에 담겼습니다.") + `a.prod-order-notifier-link`("장바구니 바로가기 >").
 *   할인 "…담기 완료" 말풍선은 받지 못했다. 클래스는 바뀔 수 있어 쓰지 않고,
 *   누른 뒤 정해진 시간 안에 **"장바구니에 담겼" 문구가 든 보이는 요소**가 나타나는지로 확인한다
 *   (아래 watchCartConfirmation). "장바구니 바로가기"와 ×는 누르지 않는다 (다음 품목 화면으로 옮기면 사라진다).
 *   2026-11-30 심바 PC: 실제로 담겼는데 첫 판의 확인(문구 그대로 + 새로 생긴 요소만)이 놓쳤다. 그래서 아래처럼 넓혔다.
 * - 묶음 옵션 라디오는 src/content/bundle-option.ts.
 * - "바로 구매"·옵션·쿠폰·수량 +/− 단추는 찾지도 누르지도 않는다.
 */

export const CART_BUTTON_TEXT = "장바구니 담기";
/**
 * 담긴 뒤 말풍선에서 찾는 글 (공백·줄바꿈을 지운 글에서 찾는다). 말풍선은 늘 같지 않다 (2026-11-30 심바 PC):
 * - "상품이 장바구니에 담겼습니다." + "장바구니 바로가기 >"
 * - "1,950원 할인받고 담기 완료" + 할인 종료 카운트다운 + "장바구니 가기"
 * 문구가 든 요소, 또는 말풍선의 장바구니로 가는 단추가 누른 뒤 새로 보이면 담긴 것으로 본다. 그 단추는 누르지 않는다.
 */
export const CART_ADDED_TEXTS: readonly string[] = [
  "장바구니에담겼",
  "담기완료",
];
/** 말풍선의 장바구니로 가는 단추 글 (공백을 지운 글이 이것으로 시작) */
export const CART_GO_BUTTON_TEXTS: readonly string[] = [
  "장바구니가기",
  "장바구니바로가기",
];

function hasAddedText(text: string): boolean {
  return CART_ADDED_TEXTS.some((marker) => text.includes(marker));
}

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

/** 공백·줄바꿈을 지운 글 */
export function compactText(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, "");
}

/** 화면에 그려져 보이는가: display·visibility·opacity 0·크기 0이 아님 */
function isShown(element: Element): boolean {
  if (
    typeof element.checkVisibility === "function" &&
    !element.checkVisibility({
      visibilityProperty: true,
      opacityProperty: true,
    })
  ) {
    return false;
  }
  const rect = element.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/** 우리 목록 요소 (테스트 빌드는 그림자 DOM이 열려 있어 그 안은 보지 않는다) */
const OWN_HOST = "JIPBAP-SHOPPING";

/**
 * 담긴 표시 요소들: 문구가 든 가장 안쪽 요소, 장바구니로 가는 단추. 문구가 여러 요소(굵은 글씨 등)와 줄바꿈으로 나뉘어도 그 요소들을 모두 감싼 요소로 잡는다.
 * 열린 그림자 DOM과 같은 출처 iframe 안도 본다 (쿠팡 말풍선이 그 안에 그려질 수 있어서).
 */
function addedTextElements(root: Document | ShadowRoot): Element[] {
  // iframe의 문서는 다른 창의 Document라 instanceof로 가르지 않는다
  const top = "body" in root ? root.body : root;
  if (top === null) return [];
  const found: Element[] = [];
  // 1) 문구가 든 가장 안쪽 요소: 글에 문구가 없는 가지는 내려가지 않는다 (짧은 간격으로 다시 보므로 가볍게)
  const visit = (element: Element) => {
    if (element.tagName === OWN_HOST) return;
    if (!hasAddedText(compactText(element.textContent))) return;
    const before = found.length;
    for (const child of Array.from(element.children)) visit(child);
    if (found.length === before) found.push(element);
  };
  for (const child of Array.from(top.children)) visit(child);
  // 2) 말풍선의 장바구니로 가는 단추
  for (const element of Array.from(
    top.querySelectorAll('button, a, [role="button"]'),
  )) {
    const text = compactText(element.textContent);
    if (CART_GO_BUTTON_TEXTS.some((marker) => text.startsWith(marker))) {
      found.push(element);
    }
  }
  // 3) 열린 그림자 DOM과 같은 출처 iframe 안 (textContent에 들어오지 않는다)
  for (const element of Array.from(top.querySelectorAll("*"))) {
    if (element.tagName === OWN_HOST) continue;
    if (element.shadowRoot !== null) {
      found.push(...addedTextElements(element.shadowRoot));
    }
    if (element.tagName === "IFRAME") {
      try {
        const inner = (element as HTMLIFrameElement).contentDocument;
        if (inner !== null) found.push(...addedTextElements(inner));
      } catch {
        // 다른 출처 iframe은 볼 수 없다
      }
    }
  }
  return found;
}

function shownAddedTextElements(doc: Document): Set<Element> {
  return new Set(addedTextElements(doc).filter(isShown));
}

export type CartConfirmationWatch = {
  /** 시간 안에 문구가 보이게 되면 true. 한 번만 부른다 */
  wait: (timeoutMs: number) => Promise<boolean>;
};

/** 문서 변화가 없어도(움직임으로 서서히 보이기 등) 이 간격으로 다시 본다 */
const RECHECK_MS = 150;

/**
 * 누르기 직전에 시작한다. 그때 **보이던** 요소는 빼고, 그 뒤에 보이게 된 요소를 센다 (한 번이라도 보이면 담음. 말풍선이 금방 닫혀도 된다):
 * 새로 생긴 요소, 숨어 있다가(hidden·display·visibility·opacity) 보이게 된 요소 모두.
 * 문서 변화(요소 추가·글자·class·style·hidden 속성)를 지켜보고, 변화가 없어도 짧은 간격으로 다시 본다.
 */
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
          clearInterval(interval);
          clearTimeout(timer);
          resolve(result);
        };
        const check = () => {
          if (appeared()) end(true);
        };
        const observer = new MutationObserver(check);
        observer.observe(doc.documentElement, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: ["class", "style", "hidden", "aria-hidden", "open"],
        });
        const interval = setInterval(check, RECHECK_MS);
        const timer = setTimeout(() => end(appeared()), timeoutMs);
        check();
      }),
  };
}
