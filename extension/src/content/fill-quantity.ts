/**
 * 쿠팡 상품 화면의 수량 칸 채우기 (F2-39, Q-EXT3, design-v2 20.7). 쿠팡 문서를 뒤지는 코드는 이 파일에만 있다
 * (src/no-page-reading.test.ts가 지킨다). 쿠팡의 버튼은 누르지 않는다 (src/no-page-clicks.test.ts).
 *
 * 쿠팡 PC 상품 화면의 수량 칸 (2026-11-30 심바 PC에서 받은 HTML, 2026-12-01 다시 받아 같은 구조 확인):
 *   div(inline-flex) 안에 `input[type=text][maxlength="6"]`(처음 값 "1") + 옆 div 안에 button 둘("수량빼기", "수량더하기", 글자 뒤 아이콘 i).
 *   쿠팡의 숨은 단추 글자는 아이콘과 반대다: 글자 "수량더하기" 단추가 실제로는 빼기(icon-minus)라 값이 1이면 disabled다
 *   (2026-12-09 받은 HTML 세 개, docs/stack-v2.md E.14.8 (마)). 그래서 단추 상태로 수량 한도를 판단하지 않는다
 *   (넣기 전 한도 검사 isQuantityCapped는 2026-12-09 decisions 383행 ③으로 뺐다). 단추는 칸을 찾는 데만 쓴다.
 *   숫자를 직접 칠 수 있는 칸이라 Q-EXT3의 "단추로만 바뀌는 구조"가 아니다. 버튼은 누르지 않는다.
 * 클래스 이름은 `twc-` 유틸 클래스뿐이라 바뀌기 쉬워 쓰지 않는다. 대신 구조와 글자로 찾는다:
 *   글자가 "수량더하기"인 button에서 위로 몇 단계 올라가며, 그 안의 `input[type=text][maxlength="6"]`을 찾는다.
 *
 * 값은 브라우저 원래의 value setter로 넣고 input·change 이벤트를 보낸다 (React 같은 프레임워크가 그린 칸도 상태가 바뀐다.
 * 2026-11-29 시험: React 19 제어 입력에서 확인, docs/stack-v2.md E.8). 넣은 뒤 다시 읽어 같은지 본다. 다르면 mismatch.
 */
import type { FillResult } from "../messages.ts";

/** 수량 칸 옆 버튼의 글자 (이 버튼은 찾는 데만 쓰고 누르지 않는다. 실제로는 빼기 단추다, 위 설명) */
const PLUS_BUTTON_TEXT = "수량더하기";
const QUANTITY_INPUT = 'input[type="text"][maxlength="6"]';
/** 버튼에서 몇 단계까지 올라가며 칸을 찾나 (버튼 → 버튼 묶음 div → 칸과 버튼을 함께 감싼 div) */
const MAX_ANCESTOR_STEPS = 3;

export function findQuantityInput(root: ParentNode): HTMLInputElement | null {
  for (const button of Array.from(root.querySelectorAll("button"))) {
    if (button.textContent?.trim() !== PLUS_BUTTON_TEXT) continue;
    let ancestor: HTMLElement | null = button.parentElement;
    for (let step = 0; ancestor !== null && step < MAX_ANCESTOR_STEPS; step++) {
      const input = ancestor.querySelector(QUANTITY_INPUT);
      if (input instanceof HTMLInputElement && !input.disabled) return input;
      ancestor = ancestor.parentElement;
    }
  }
  return null;
}

type FillOptions = {
  /** 칸을 기다리는 시간 (화면이 늦게 그려질 수 있다) */
  timeoutMs: number;
  /** 넣은 뒤 다시 읽기까지 */
  settleMs: number;
  wait: (ms: number) => Promise<void>;
};

export async function fillQuantity(
  quantity: number,
  options: FillOptions,
): Promise<FillResult> {
  const step = 100;
  let input = findQuantityInput(document);
  for (
    let waited = 0;
    input === null && waited < options.timeoutMs;
    waited += step
  ) {
    await options.wait(step);
    input = findQuantityInput(document);
  }
  if (input === null) return "not_found";

  const text = String(quantity);
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  if (setter === undefined) return "not_found";
  setter.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await options.wait(options.settleMs);
  return input.value === text ? "filled" : "mismatch";
}
