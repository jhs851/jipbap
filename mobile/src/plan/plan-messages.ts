/**
 * 식단 화면의 문구 (docs/design-v2.md 1.11, 2.7, 2.9). 문구는 명세의 굵은 글자 그대로다.
 */

/** 저장이 예상 못 한 오류로 실패했을 때 (1.11, 모든 화면이 같은 문장) */
export const SAVE_FAILED = "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

/** 다시 불러오기가 실패했을 때 (1.11) */
export const REFRESH_FAILED =
  "새로 불러오지 못했습니다. 지금 보이는 내용은 마지막으로 불러온 것입니다.";

/** 규칙에 따른 거절 (2.9 표). 표에 따로 없는 사유는 OTHER_REFUSAL */
const REFUSALS: Record<string, string> = {
  confirmed_week: "확정한 주는 새로 짤 수 없습니다.",
  past_week: "지난 주는 보기 전용이라 바꿀 수 없습니다.",
  lunch_recipes_too_few:
    "점심 레시피가 2개 이상 있어야 식단을 짤 수 있습니다. 레시피 화면에서 확인해 주세요.",
  dinner_recipes_too_few:
    "저녁 레시피가 2개 이상 있어야 식단을 짤 수 있습니다. 레시피 화면에서 확인해 주세요.",
  not_enough_recipes:
    "레시피가 모자라 식단을 짤 수 없습니다. 레시피 화면에서 활성 레시피를 확인해 주세요.",
  not_a_candidate:
    "이 메뉴로는 바꿀 수 없습니다. 식단이 달라졌습니다. 시트를 닫고 다시 열어 주세요.",
};

const OTHER_REFUSAL =
  "지금은 할 수 없는 동작입니다. 화면을 아래로 당겨 새로 고친 뒤 다시 시도해 주세요.";

export function refusalMessage(reason: string): string {
  return REFUSALS[reason] ?? OTHER_REFUSAL;
}

/** 새로 짜기 (2.7). 기준 못 맞춘 날 알림은 2.7 5번(2026-12-14 고침, design-v3 61.1) — 대화 새로 짜기(assistant-apply-target.ts)도 같은 문장 */
export const REGENERATING = "식단을 짜는 중…";
export function missedDaysNotice(count: number): string {
  return `기준을 맞추지 못한 날이 ${count}일 있습니다. 레시피를 고르게 쓰면서 기준에 가장 가까운 식단으로 채웠습니다. 요일 줄에 표시된 날을 확인하고, 필요하면 끼니를 교체해 주세요.`;
}
export const REGENERATE_CONFIRM = {
  title: "식단을 새로 짤까요?",
  body: "지금 초안의 메뉴가 모두 바뀝니다. 외식·스킵으로 표시한 끼니는 그대로 남습니다.",
  cancel: "취소",
  proceed: "새로 짜기",
} as const;

/** 확정 (2.7) */
export const CONFIRMED = "확정했습니다. 장보기 목록이 만들어졌습니다.";
export const CONFIRMED_WEEK_SUBTITLE = "확정한 주는 새로 짤 수 없습니다";

/** 교체 (2.7, 2.8) */
export function snackChangedNotice(
  slotLabel: string,
  from: string,
  to: string,
): string {
  return `${slotLabel}을 바꾸면서 간식도 바뀌었습니다: ${from} → ${to}`;
}
export const SWAP_HELP =
  "이틀 연속 금지, 같은 날 단백질 겹침, 하루 기준을 지키는 메뉴만 나옵니다.";
export const SWAP_HELP_MISSED =
  "이틀 연속 금지와 같은 날 단백질 겹침을 지키고, 하루 기준에서 지금보다 멀어지지 않는 메뉴만 나옵니다.";
export const SWAP_ALL_STAY_MISSED =
  "이 날은 어떤 메뉴로 바꿔도 하루 기준을 맞출 수 없습니다. 지금보다 기준에서 멀어지지 않는 메뉴만 나옵니다.";
export const SWAP_EMPTY_TITLE = "바꿀 수 있는 메뉴가 없습니다";
export const SWAP_EMPTY_BODY =
  "이틀 연속 금지, 같은 날 단백질 겹침, 하루 기준을 모두 지키는 다른 메뉴가 없습니다. 지금 메뉴가 그대로 유지됩니다.";
export const SWAP_EMPTY_BODY_MISSED =
  "이틀 연속 금지와 같은 날 단백질 겹침을 지키면서 하루 기준에서 지금보다 멀어지지 않는 다른 메뉴가 없습니다. 지금 메뉴가 그대로 유지됩니다.";

/** 외식·스킵 해제 (2.7) */
export function releasedNotice(menuName: string): string {
  return `메뉴를 다시 넣었습니다: ${menuName}`;
}
export function releasedMissedNotice(menuName: string): string {
  return `메뉴를 다시 넣었습니다: ${menuName}. 이 날은 하루 기준을 맞추지 못했습니다.`;
}
export function releaseSnackChangedNotice(
  slotLabel: string,
  outLabel: string,
  from: string,
  to: string,
): string {
  return `${slotLabel} ${outLabel}을 해제하면서 간식도 바뀌었습니다: ${from} → ${to}`;
}
export const NO_RECIPE_FITS =
  "넣을 수 있는 메뉴가 없어 해제하지 못했습니다. 앞뒤 날이나 같은 날 다른 끼니의 메뉴를 교체한 뒤 다시 시도해 주세요.";

/** 먹은 뒤 평가 (12.2, 12.4) */
export const RATING_SECTION_TITLE = "먹은 뒤 평가";
export const CLEAR_RATING = "평가 지우기";
const FUTURE_MEAL = "아직 지나지 않은 끼니는 평가할 수 없습니다.";

/** 평가 요청 알림의 버튼으로 들어왔는데 알림 뒤에 그 칸의 메뉴가 바뀌었을 때 (11.2 나 방식, warn) */
export const RATING_MENU_CHANGED =
  "이 끼니의 메뉴가 알림 뒤에 바뀌어 평가하지 않았습니다. 지금 메뉴로 다시 골라 주세요.";

/** 평가 거절 문구 (12.4 표): past_week는 2.9와 같고, 그 밖은 2.9의 "그 밖" 문구 */
export function ratingRefusalMessage(reason: string): string {
  return reason === "future_meal" ? FUTURE_MEAL : refusalMessage(reason);
}
