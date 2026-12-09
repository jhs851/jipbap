/**
 * 모바일 쿠팡 상품 화면의 **보이는** 수량 칸 찾기·채우기 (F3-40 1·10번, stack-v2 E.14.8 (가)·E.14.10 "F3-40 자동 담기 선택자").
 * 운반 층(Safari 확장 메시지·웹뷰 postMessage)과 상관없는 순수 모듈이다: 받은 문서(root)만 읽고 쓴다.
 * 쿠팡 페이지를 읽는 파일이라 src/no-page-reading.test.ts의 허용 목록에 있다. 쿠팡의 단추는 누르지 않는다.
 *
 * 쿠팡 상품 화면은 PC와 아이폰이 같은 `www.coupang.com` 문서이고, `.product-quantity` 안에 수량 칸 묶음이 **두 벌** 있다:
 *   ① `div.max-[600px]:twc-hidden` = input → 단추 묶음("수량빼기"·"수량더하기")   — 폭 600 이하에서 숨음
 *   ② `div.min-[601px]:twc-hidden` = 단추 → input → 단추                         — 폭 601 이상에서 숨음
 * 둘 다 `input[type=text][maxlength="6"]`이다. PC용 src/content/fill-quantity.ts는 문서 순서로 첫 칸(①)을 골라
 * 아이폰 접은 화면(466)에서 **숨은 칸**에 넣는다. 그래서 여기서는 구조로 찾은 칸들 중 **지금 보이는 칸 하나**를 고른다.
 * 아이폰 편 화면(951)에서는 ①이 보인다 — 폭으로 칸을 정해 두지 않고 매번 보이는 칸을 새로 고른다(E.14.10 1·2번).
 *
 * 찾는 방법은 PC와 같다: 글자가 "수량더하기"인 button에서 위로 몇 단계 올라가며 `input[type=text][maxlength="6"]`을 찾는다.
 * 그 단추는 실제로는 빼기 단추이고(숨은 글자가 아이콘과 반대, E.14.8 (마)) 찾는 데만 쓴다. 단추 상태로 수량 한도를 판단하지 않는다.
 * 두 칸이 한 값을 함께 보이는지는 미확인이라, 넣은 뒤와 담기 직전에는 그때 보이는 칸을 **다시 찾아** 읽는다(넣은 칸을 붙들고 있지 않는다).
 */

/** 채우기 결과. 운반 층의 메시지 타입(messages.ts FillResult)과 같은 모양이지만 그 파일에 기대지 않는다 */
export type VisibleFillResult = "filled" | "not_found" | "mismatch";

const PLUS_BUTTON_TEXT = "수량더하기";
const QUANTITY_INPUT = 'input[type="text"][maxlength="6"]';
/** 버튼에서 몇 단계까지 올라가며 칸을 찾나 (PC와 같다: 버튼 → 버튼 묶음 div → 칸과 버튼을 함께 감싼 div) */
const MAX_ANCESTOR_STEPS = 3;
/** 칸이 그려지기를 기다리며 다시 찾는 간격 */
const FIND_STEP_MS = 100;

/** 화면에 그려져 보이는가: display·visibility·opacity 0·크기 0이 아님 (add-to-cart.ts의 담긴 표시 확인과 같은 기준) */
export function isShown(element: Element): boolean {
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

/** 구조로 찾은 수량 칸들 (중복 없이, 문서 순서) */
function quantityInputs(root: ParentNode): HTMLInputElement[] {
  const found = new Set<HTMLInputElement>();
  for (const button of Array.from(root.querySelectorAll("button"))) {
    if (button.textContent?.trim() !== PLUS_BUTTON_TEXT) continue;
    let ancestor: HTMLElement | null = button.parentElement;
    for (let step = 0; ancestor !== null && step < MAX_ANCESTOR_STEPS; step++) {
      const input = ancestor.querySelector(QUANTITY_INPUT);
      if (input instanceof HTMLInputElement) {
        found.add(input);
        break;
      }
      ancestor = ancestor.parentElement;
    }
  }
  return Array.from(found);
}

/**
 * 지금 보이는 수량 칸. 보이는 칸이 정확히 하나일 때만 그 칸, 없거나 둘 이상이면 null (어느 칸이 담기에 쓰이는지 모르므로 넣지 않는다).
 * 숨은 칸·disabled 칸은 고르지 않는다.
 */
export function findVisibleQuantityInput(
  root: ParentNode,
): HTMLInputElement | null {
  const shown = quantityInputs(root).filter(
    (input) => !input.disabled && isShown(input),
  );
  return shown.length === 1 ? (shown[0] ?? null) : null;
}

/** 보이는 수량 칸의 지금 값 (칸이 없으면 null). 넣은 뒤·담기 직전 다시 읽기에 쓴다 */
export function readVisibleQuantity(root: ParentNode): string | null {
  return findVisibleQuantityInput(root)?.value ?? null;
}

export type VisibleFillOptions = {
  /** 칸을 기다리는 시간 (화면이 늦게 그려질 수 있다) */
  timeoutMs: number;
  /** 넣은 뒤 다시 읽기까지 */
  settleMs: number;
  wait: (ms: number) => Promise<void>;
};

/** 보이는 칸이 나타날 때까지 기다린다. 끝까지 없으면 null */
export async function waitVisibleQuantityInput(
  root: ParentNode,
  options: Pick<VisibleFillOptions, "timeoutMs" | "wait">,
): Promise<HTMLInputElement | null> {
  let input = findVisibleQuantityInput(root);
  for (
    let waited = 0;
    input === null && waited < options.timeoutMs;
    waited += FIND_STEP_MS
  ) {
    await options.wait(FIND_STEP_MS);
    input = findVisibleQuantityInput(root);
  }
  return input;
}

/**
 * 보이는 칸에 수량을 넣고, 잠시 뒤 **그때 보이는 칸을 다시 찾아** 같은 값인지 본다.
 * 값은 브라우저 원래의 value setter로 넣고 input·change 이벤트를 보낸다 (PC fill-quantity.ts와 같은 방법, stack-v2 E.8).
 * - not_found: 보이는 칸이 하나로 정해지지 않음
 * - mismatch: 넣은 뒤 보이는 칸의 값이 다름 (쿠팡이 되돌림, 그사이 폭이 바뀌어 다른 칸이 보임 등)
 * 품목 하나 누르기(F3-40 1번)도 이 함수를 쓴다 — 크기 탭·묶음 옵션은 건드리지 않는다.
 */
export async function fillVisibleQuantity(
  root: ParentNode,
  quantity: number,
  options: VisibleFillOptions,
): Promise<VisibleFillResult> {
  const input = await waitVisibleQuantityInput(root, options);
  if (input === null) return "not_found";
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  if (setter === undefined) return "not_found";
  const text = String(quantity);
  setter.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await options.wait(options.settleMs);
  return readVisibleQuantity(root) === text ? "filled" : "mismatch";
}
