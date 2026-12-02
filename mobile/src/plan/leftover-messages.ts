/**
 * 남은 끼니 문구 (design-v3 38.3~38.5). 문구는 명세의 굵은 글자 그대로이고, 중괄호 자리만 값으로 채운다.
 */
import type { MealRef } from "../../../domain/plan.ts";
import { OBJECT, TOPIC, withParticle } from "../text/korean-particle";
import {
  formatMealRef,
  formatMealRefForReader,
  formatMealRefWeekday,
} from "./leftover-format";
import { formatDayShort } from "./plan-format";

/** 처음 끼니 칸 넷째 줄 (38.3) */
export function firstMealLine(at: MealRef | null): string {
  return at === null
    ? "남은 한 끼 있음 · 아직 넣지 않음"
    : `남은 한 끼 → ${formatMealRef(at)}`;
}
export function firstMealReader(at: MealRef | null): string {
  return at === null
    ? "남은 한 끼 있음, 아직 넣지 않음"
    : `남은 한 끼, ${formatMealRefForReader(at)}`;
}

/** 남은 끼니 칸 넷째 줄 (38.3) */
export function leftoverCellLine(of: MealRef): string {
  return `${formatMealRef(of)}에 만든 것 · 재료는 장보기에 따로 없음`;
}
export function leftoverCellReader(of: MealRef): string {
  return `${formatMealRefForReader(of)}에 만든 것, 재료는 장보기에 따로 없음`;
}

/** 남은 끼니 칸의 첫 줄 끝 (38.3, 38.6) */
export const LEFTOVER_SLOT_SUFFIX = "남은 끼니";

/** 남은 끼니 칸을 교체·외식·스킵한 뒤 완료 알림에 붙는 문장 (38.3) */
export function leftoverReopenedSentence(of: MealRef): string {
  return `${formatMealRef(of)} 메뉴의 남은 한 끼는 다시 넣을 수 있습니다.`;
}

/** 처음 끼니를 바꿔 남은 끼니 칸이 다시 채워졌을 때 처음 끼니 칸 안 알림 (38.3) */
export function leftoverRefilledNotice(
  cell: MealRef,
  menuName: string,
): string {
  return `남은 끼니로 넣었던 ${formatMealRef(cell)}에는 새 메뉴를 넣었습니다: ${menuName}`;
}

/**
 * 다시 채울 맞는 메뉴가 없을 때 (refill의 recipe가 null: 그 칸은 원래 메뉴의 보통 칸으로 남고 재료가 장보기에 더해진다, 38.3·38.5).
 * 확정한 주에만 장보기 문장을 붙인다.
 */
const NOW_REGULAR = "이제 보통 끼니라 재료가 장보기에 더해집니다.";
function keptSentence(menuName: string, confirmed: boolean): string {
  const kept = `맞는 새 메뉴가 없어 ${withParticle(menuName, OBJECT)} 그대로 두었습니다.`;
  return confirmed ? `${kept} ${NOW_REGULAR}` : kept;
}
/** 처음 끼니를 바꿔 남은 끼니 칸을 채우지 못함 (38.3) */
export function leftoverKeptNotice(
  cell: MealRef,
  menuName: string,
  confirmed: boolean,
): string {
  return `남은 끼니로 넣었던 ${withParticle(formatMealRef(cell), TOPIC)} ${keptSentence(menuName, confirmed)}`;
}
/** 시트 (38.4) */
export const PLACE_TITLE = "남은 끼니 넣기";
export const MOVE_TITLE = "남은 끼니 옮기기";
export function sheetFirstLine(menuName: string, first: MealRef): string {
  return `${menuName} · ${formatMealRef(first)}에 만듦`;
}
export const SHEET_HELP =
  "같은 주에서 이 끼니 뒤의 점심·저녁 칸에 넣을 수 있습니다. 넣은 칸의 원래 메뉴와 그 재료는 빠집니다.";
export function dayHeading(date: string, today: string): string {
  return date === today
    ? `${formatDayShort(date)} · 오늘`
    : formatDayShort(date);
}
export const TARGET_BLOCKED = "넣을 수 없음";
export const TARGET_CURRENT = "지금 남은 끼니";
export const WARNING_TAGS = {
  consecutive_days: "이틀 연속",
  same_day: "같은 날",
  replaces_two_meal: "두 끼 메뉴",
} as const;

/** 넣을 수 있는 칸이 없을 때 (38.4) */
export const NO_TARGET_TITLE = "넣을 수 있는 칸이 없습니다";
export const NO_TARGET_LAST_MEAL =
  "남은 끼니는 같은 주에서 만든 끼니 뒤의 점심·저녁 칸에만 넣을 수 있습니다. 이 메뉴는 이번 주의 마지막 끼니라 넣을 칸이 없습니다.";
export const NO_TARGET_ALL_OUT =
  "이 끼니 뒤의 점심·저녁 칸이 모두 외식·스킵·치팅이라 넣을 수 없습니다.";

/** 경고창 (38.5) */
type WarningAlertInput = {
  menuName: string;
  first: MealRef;
  target: MealRef;
  /** 넣을 칸의 지금 메뉴 이름 */
  targetMenu: string;
  /** 확정한 주면 "그 재료도 장보기에서 빠집니다"를 붙인다 */
  confirmed: boolean;
};

function droppedSentence({
  target,
  targetMenu,
  confirmed,
}: WarningAlertInput): string {
  return confirmed
    ? `${formatMealRefWeekday(target)}의 ${withParticle(targetMenu, TOPIC)} 빠지고 그 재료도 장보기에서 빠집니다.`
    : `${formatMealRefWeekday(target)}의 ${withParticle(targetMenu, TOPIC)} 빠집니다.`;
}

export function consecutiveAlert(input: WarningAlertInput) {
  return {
    title: "이틀 연속으로 먹게 됩니다",
    body: `${withParticle(input.menuName, OBJECT)} ${formatMealRef(input.first)}과 ${formatMealRef(input.target)}에 먹습니다. ${droppedSentence(input)}`,
  };
}

export function sameDayAlert(input: WarningAlertInput) {
  return {
    title: "같은 날 두 번 먹게 됩니다",
    body: `${withParticle(input.menuName, OBJECT)} ${formatDayShort(input.first.date)} 점심과 저녁에 먹습니다. ${droppedSentence(input)}`,
  };
}

export const OTHER_TWO_MEAL_TITLE = "다른 두 끼 메뉴가 빠집니다";
/** otherLeftoverAt: 그 메뉴의 남은 끼니 칸. 넣지 않았으면 null */
export function otherTwoMealBody(
  target: MealRef,
  targetMenu: string,
  otherLeftoverAt: MealRef | null,
): string {
  const tail =
    otherLeftoverAt === null
      ? "그 남은 한 끼도 사라집니다."
      : `그 남은 끼니(${formatMealRef(otherLeftoverAt)})에도 새 메뉴가 들어갑니다.`;
  return `${formatMealRef(target)}의 ${withParticle(targetMenu, TOPIC)} 두 끼 메뉴입니다. 넣으면 이 메뉴가 빠지고, ${tail}`;
}

export const MOVE_ALERT_TITLE = "남은 끼니를 옮길까요?";
export function moveAlertBody(from: MealRef, to: MealRef): string {
  return `${formatMealRef(from)}에서 ${formatMealRef(to)}으로 옮깁니다. ${formatMealRefWeekday(from)}에는 새 메뉴가 들어갑니다.`;
}

/** 결과 (38.5) */
export function placedNotice(replacedName: string, confirmed: boolean): string {
  return confirmed
    ? `남은 끼니를 넣었습니다. ${withParticle(replacedName, TOPIC)} 빠지고 그 재료도 장보기에서 빠졌습니다.`
    : `남은 끼니를 넣었습니다. ${withParticle(replacedName, TOPIC)} 빠졌습니다.`;
}
export const MOVED_NOTICE = "남은 끼니를 옮겼습니다.";
export const MISSED_SUFFIX = "이 날은 하루 기준을 맞추지 못했습니다.";
/**
 * 넣기·옮기기에서 다른 칸이 바뀐 것을 고른 칸 알림 뒤에 잇는 문장 (38.5 "다른 칸이 바뀐 것은 고른 칸에서 알린다").
 * 옮기기의 옛 칸: `{목 12.10 저녁}에는 새 메뉴를 넣었습니다: {제육볶음 + 밥}`
 * 다른 두 끼 메뉴의 남은 끼니 칸: `{차돌박이 숙주볶음 + 밥}의 남은 끼니였던 {토 12.12 점심}에는 새 메뉴를 넣었습니다: {…}`
 * 맞는 새 메뉴가 없으면(recipe null) 그대로 두었다는 문장 (확정한 주면 장보기 문장을 붙인다).
 */
export function movedAwaySentence(
  cell: MealRef,
  newMenu: string | null,
  keptMenu: string,
  confirmed: boolean,
): string {
  if (newMenu !== null) {
    return `${formatMealRef(cell)}에는 새 메뉴를 넣었습니다: ${newMenu}`;
  }
  return `${withParticle(formatMealRef(cell), TOPIC)} ${keptSentence(keptMenu, confirmed)}`;
}
export function otherTwoMealSentence(
  otherMenu: string,
  cell: MealRef,
  newMenu: string | null,
  confirmed: boolean,
): string {
  const head = `${otherMenu}의 남은 끼니였던 ${formatMealRef(cell)}`;
  if (newMenu !== null) return `${head}에는 새 메뉴를 넣었습니다: ${newMenu}`;
  const kept = `${withParticle(head, TOPIC)} 맞는 새 메뉴가 없어 그대로 두었습니다.`;
  return confirmed ? `${kept} ${NOW_REGULAR}` : kept;
}

/** 거절 (38.5 표) */
const REFUSALS: Record<string, string> = {
  not_after_first_meal:
    "이 칸에는 넣을 수 없습니다. 식단이 달라졌습니다. 시트를 닫고 다시 열어 주세요.",
  not_lunch_dinner:
    "이 칸에는 넣을 수 없습니다. 식단이 달라졌습니다. 시트를 닫고 다시 열어 주세요.",
  not_recipe_cell:
    "이 칸에는 넣을 수 없습니다. 식단이 달라졌습니다. 시트를 닫고 다시 열어 주세요.",
  other_week:
    "이 칸에는 넣을 수 없습니다. 식단이 달라졌습니다. 시트를 닫고 다시 열어 주세요.",
  past_week: "지난 주는 보기 전용이라 바꿀 수 없습니다.",
  not_two_meal:
    "이 메뉴는 이제 두 끼 메뉴가 아닙니다. 시트를 닫고 다시 열어 주세요.",
};

/** 표에 없는 사유는 undefined (부르는 쪽이 식단 화면의 그 밖 문구를 쓴다) */
export function leftoverRefusalMessage(reason: string): string | undefined {
  return REFUSALS[reason];
}
