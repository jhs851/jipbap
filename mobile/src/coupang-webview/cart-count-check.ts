/**
 * 담기 확인의 개수 칸 검사 (design-v2 20.15 "받는 값과 동작", 앱 자리 design-v3 54.5).
 * 받는 값은 0 이상 99 이하의 정수, 0 = 이번에 뺌(재고 확인 줄은 담지 않음). 앞뒤 공백은 무시한다.
 * 둘 이상에 걸리면 표의 아래쪽(숫자가 아님 > 소수 > 범위 > 빈칸)부터 고른다.
 */
export const CART_COUNT_MAX = 99;

export const CART_COUNT_ERROR = {
  empty: "개수를 넣어 주세요. 이번에 빼려면 0을 넣어 주세요.",
  range: "0부터 99까지 넣어 주세요.",
  decimal: "소수 없이 넣어 주세요.",
  notNumber: "숫자로 넣어 주세요.",
} as const;

/** 재고 확인 줄의 빈칸 문구 (바-11, 20.15 "받는 값" — 재고 확인 줄의 0은 "뺌"이 아니다. 나머지 셋은 일반 줄과 같다) */
export const CART_COUNT_EMPTY_STOCK =
  "개수를 넣어 주세요. 담지 않으려면 0을 넣어 주세요.";

export type CartCountCheck =
  | { kind: "ok"; value: number }
  | { kind: "error"; error: keyof typeof CART_COUNT_ERROR };

export function checkCartCount(text: string): CartCountCheck {
  const typed = text.trim();
  if (typed === "") return { kind: "error", error: "empty" };
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(typed)) {
    return { kind: "error", error: "notNumber" };
  }
  if (typed.includes(".")) return { kind: "error", error: "decimal" };
  const value = Number(typed);
  if (value < 0 || value > CART_COUNT_MAX) {
    return { kind: "error", error: "range" };
  }
  return { kind: "ok", value };
}
