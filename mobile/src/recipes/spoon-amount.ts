/**
 * 숟가락 도움 (design-v3 41.2): ml 줄의 분량 칸에 1큰술 15 ml·1작은술 5 ml를 더한다. 저장 값은 ml 숫자 하나다 (decisions 291행).
 * 상한은 레시피 재료 줄 분량의 상한 999,999.99 (api-v3 6.3). 넘기면 값을 바꾸지 않는다.
 */
export const TABLESPOON_ML = 15;
export const TEASPOON_ML = 5;
export const AMOUNT_MAX = 999_999.99;

export type SpoonResult =
  | { ok: true; amount: string }
  | { ok: false; reason: "not_number" | "over_max" };

/** 소수는 필요한 자리까지 (둘째 자리), 끝의 0은 뗀다: `12.5`, `20` */
function show(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function addSpoon(current: string, ml: number): SpoonResult {
  const trimmed = current.trim();
  if (trimmed !== "" && !/^\d+(\.\d+)?$/.test(trimmed)) {
    return { ok: false, reason: "not_number" };
  }
  const next = (trimmed === "" ? 0 : Number(trimmed)) + ml;
  if (next > AMOUNT_MAX) return { ok: false, reason: "over_max" };
  return { ok: true, amount: show(next) };
}
