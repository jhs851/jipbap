import type { ShareSlot } from "./share-meal-time";

/** 카드 제목·항목 이름의 끼니 이름 (design-v3 62.1·62.3) */
export const SHARE_MEAL_TITLE: Record<ShareSlot, string> = {
  lunch: "오늘 점심",
  dinner: "오늘 저녁",
};

/** 주 메뉴 항목 이름 (62.6). 앱 안 글은 "카톡"으로 줄이지 않는다 */
export function shareMenuLabelOf(slot: ShareSlot): string {
  return `${SHARE_MEAL_TITLE[slot]} 카카오톡 공유`;
}

/** 칸 종류별 설명 (62.2). 레시피 칸은 메뉴 이름 그대로다 */
export const SHARE_DESCRIPTION = {
  eat_out: "외식",
  skip: "안 먹어요",
  cheat: "자유 메뉴",
} as const;

/** 칸은 있는데 보낼 이름이 없을 때 항목 부제 (62.2) */
export const SHARE_NOTHING_TO_SEND = "보낼 메뉴가 없습니다";

/** 카드 버튼 글자 (62.5) */
export const SHARE_BUTTON_TITLE = "집밥 앱 소개";

/** 알림 줄(실패) 문구 (62.7) */
export const SHARE_OFFLINE =
  "인터넷에 연결되어 있지 않아 카카오톡 공유를 열지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.";
export const SHARE_FAILED =
  "카카오톡 공유를 열지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
