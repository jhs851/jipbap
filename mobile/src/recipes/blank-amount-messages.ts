/**
 * 분량 빈 줄의 표시 문구 (design-v3 58.7): 레시피 목록·보기·수정 폼. 장보기 문구는 shopping/shopping-format.ts.
 */
import { formatNumber } from "../plan/plan-format";

/** 알약 글자 (58.7-1, 비활성 알약과 같은 모양) */
export const BLANK_PILL = "분량 빔";

/** 레시피 목록 맨 위 알림 줄 (58.7-2) */
export function blankListNotice(count: number): string {
  return `분량이 빈 레시피가 ${formatNumber(count)}개 있습니다. 채우기 전까지 영양 값이 낮을 수 있습니다. 분량 빔 표시가 있는 레시피를 눌러 채워 주세요.`;
}

/** 레시피 보기 머리 아래 알림 줄 (58.7-3) */
export function blankViewNotice(
  names: readonly string[],
  inTrash: boolean,
): string {
  const last = inTrash
    ? "휴지통에서 되살린 뒤 채울 수 있습니다."
    : "오른쪽 위 '수정'에서 채워 주세요.";
  return `${names.join(", ")}의 분량이 비어 있습니다. 채우기 전까지 영양 값이 그만큼 낮을 수 있습니다. ${last}`;
}

/** 수정 폼 맨 위 알림 줄 (58.7-5 3번) */
export function blankFormNotice(names: readonly string[]): string {
  return `분량이 빈 재료가 있습니다: ${names.join(", ")}. 채워야 저장할 수 있습니다.`;
}

/** 분량 칸 아래 바꾸기 전 분량 (58.7-5 2번) */
export function previousAmountLine(amount: string): string {
  return `단위를 바꾸기 전 분량: ${amount}`;
}

export const BLANK_PLACEHOLDER = "채워 주세요";

/** 분량을 채워 다시 계산한 뒤 영양 묶음의 15.3 1번 줄 (58.7-5 4번) */
export const REFILLED_FILLED =
  "분량을 채워 영양 칸을 다시 계산했습니다. 저장해야 반영됩니다.";

/**
 * 채운 분량 칸 아래 알림 줄 (58.7-5 4번): 계산 직전 칼로리 칸 글자와 결과(정수)를 견준다.
 * 다르면 `전 → 후`, 같으면 `후 그대로`, 직전 칸이 비었거나 숫자가 아니면 화살표 없이 `후`.
 */
export function refillDoneLine(before: string, after: string): string {
  const head = "영양 칸을 다시 계산했습니다: 칼로리";
  const result = Number(after);
  const shown = formatNumber(result);
  const trimmed = before.trim();
  const previous = Number(trimmed);
  if (trimmed === "" || !Number.isFinite(previous)) {
    return `${head} ${shown} kcal`;
  }
  return previous === result
    ? `${head} ${shown} kcal 그대로`
    : `${head} ${formatNumber(previous)} → ${shown} kcal`;
}

/** 재료로 계산 결과 줄 2'번: 분량이 빈 재료 (design-v3 58.7-7 2번, v2 15.3) */
export function blankAmountExcludedLine(names: string): string {
  return `분량이 빈 재료 빠짐: ${names}. 분량을 채우기 전까지 이 재료는 계산에 들어가지 않습니다. 채우면 영양 칸을 다시 계산합니다.`;
}
export const REFILL_NONE = "계산할 수 있는 재료가 없어 영양 칸은 그대로입니다.";
export function refillNoNutritionLine(nameWithTopic: string): string {
  return `${nameWithTopic} 영양 값이 없어 계산에 들어가지 않았습니다.`;
}
export const REFILL_FAILED =
  "영양 칸을 다시 계산하지 못했습니다. 위 영양 묶음의 '재료로 계산'을 눌러 주세요.";
