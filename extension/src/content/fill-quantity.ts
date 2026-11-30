/**
 * 쿠팡 상품 화면의 수량 칸 채우기 (F2-39, Q-EXT3, design-v2 20.7). 쿠팡 문서를 뒤지는 코드는 이 파일에만 있다
 * (src/no-page-reading.test.ts가 지킨다). 쿠팡의 버튼은 누르지 않는다 (src/no-page-clicks.test.ts).
 *
 * - 수량 칸을 정해 둔 선택자로 찾는다. 화면이 늦게 그려질 수 있어 잠시 다시 찾는다.
 * - 값은 브라우저 원래의 value setter로 넣고 input·change 이벤트를 보낸다 (React 같은 프레임워크가 그린 칸도 상태가 바뀐다.
 *   2026-11-29 시험: React 19 제어 입력에서 확인, docs/stack-v2.md E.8).
 * - 넣은 뒤 다시 읽어 같은지 본다. 다르면 mismatch.
 *
 * **쿠팡의 진짜 수량 칸 선택자는 아직 모른다** (쿠팡 화면이 조사 도구로는 403, design-v2 20.12, stack-v2 E.8).
 * 심바 PC에서 수량 칸의 모양을 확인한 뒤 QUANTITY_INPUT_SELECTORS에 넣는다. 수량이 +/− 단추로만 바뀌는 구조면
 * 단추를 누르는 코드를 만들지 않고 멈춰 리더십에 보고한다 (F2-39 7번, decisions.md Q-EXT3).
 */
import type { FillResult } from "../messages.ts";

/** 확인된 쿠팡 수량 칸 선택자. **비어 있다** (심바 PC 확인 대기). 비어 있으면 늘 not_found다. */
export const QUANTITY_INPUT_SELECTORS: readonly string[] = [];

/** E2E 빌드만 쓰는 가짜 상품 페이지의 수량 칸 (e2e/fixtures). 운영·개발 빌드에서는 쓰이지 않는다 */
const E2E_QUANTITY_INPUT_SELECTOR = "input[data-jipbap-e2e-quantity]";

export function quantitySelectorsFor(mode: string): readonly string[] {
  return mode === "e2e"
    ? [...QUANTITY_INPUT_SELECTORS, E2E_QUANTITY_INPUT_SELECTOR]
    : QUANTITY_INPUT_SELECTORS;
}

type FillOptions = {
  selectors: readonly string[];
  /** 칸을 기다리는 시간 */
  timeoutMs: number;
  /** 넣은 뒤 다시 읽기까지 */
  settleMs: number;
  wait: (ms: number) => Promise<void>;
};

function findInput(selectors: readonly string[]): HTMLInputElement | null {
  for (const selector of selectors) {
    const element = document.querySelector(selector);
    if (element instanceof HTMLInputElement && !element.disabled)
      return element;
  }
  return null;
}

export async function fillQuantity(
  quantity: number,
  options: FillOptions,
): Promise<FillResult> {
  if (options.selectors.length === 0) return "not_found";
  const step = 100;
  let input = findInput(options.selectors);
  for (
    let waited = 0;
    input === null && waited < options.timeoutMs;
    waited += step
  ) {
    await options.wait(step);
    input = findInput(options.selectors);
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
