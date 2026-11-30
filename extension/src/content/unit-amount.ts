/**
 * "1개에 든 양" 칸의 검사 (design-v2 20.6, API 5.5: 0보다 크고 99,999.99 이하, 소수 둘째 자리까지).
 * 서버도 같은 규칙으로 거절한다 (`invalid_unit_amount`). 화면이 먼저 막는다.
 */
import { UNIT_AMOUNT_MAX } from "../../../domain/coupang-product.ts";

export type UnitAmountCheck =
  | { ok: true; value: number }
  | {
      ok: false;
      reason:
        | "empty"
        | "not_number"
        | "not_positive"
        | "too_precise"
        | "too_large";
    };

const NUMBER_TEXT = /^\d+(\.\d+)?$/;

export function checkUnitAmount(text: string): UnitAmountCheck {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: false, reason: "empty" };
  if (!NUMBER_TEXT.test(trimmed)) return { ok: false, reason: "not_number" };
  const value = Number(trimmed);
  if (value <= 0) return { ok: false, reason: "not_positive" };
  if ((trimmed.split(".")[1] ?? "").length > 2) {
    return { ok: false, reason: "too_precise" };
  }
  if (value > UNIT_AMOUNT_MAX) return { ok: false, reason: "too_large" };
  return { ok: true, value };
}

/**
 * 칸 아래 문구. 비움·0 이하·숫자 아님은 design-v2 20.6의 문구다.
 * **소수 셋째 자리 이상, 상한 초과는 명세에 문구가 없어 임시 문구다** (designer 확인 대기).
 */
export const UNIT_AMOUNT_ERRORS: Record<
  Extract<UnitAmountCheck, { ok: false }>["reason"],
  string
> = {
  empty: "1개에 든 양을 넣어 주세요.",
  not_positive: "1개에 든 양은 0보다 커야 합니다.",
  not_number: "숫자로 넣어 주세요.",
  too_precise: "소수는 둘째 자리까지 넣어 주세요.",
  too_large: "99,999.99 이하로 넣어 주세요.",
};
