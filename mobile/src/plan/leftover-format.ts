/**
 * 남은 끼니의 칸 글자 (design-v3 38장). 날짜는 문자열을 잘라서 쓴다 (plan-format.ts와 같은 방식).
 */
import { weekdayOf } from "../../../domain/date.ts";
import type { MealRef } from "../../../domain/plan.ts";
import { formatDayShort, SLOT_LABELS, WEEKDAY_SHORT } from "./plan-format";

/** `목 12.10 저녁` */
export function formatMealRef(ref: MealRef): string {
  return `${formatDayShort(ref.date)} ${SLOT_LABELS[ref.slot]}`;
}

/** 경고창 본문의 짧은 칸: `목 저녁` */
export function formatMealRefWeekday(ref: MealRef): string {
  return `${WEEKDAY_SHORT[weekdayOf(ref.date)]} ${SLOT_LABELS[ref.slot]}`;
}

/** VoiceOver: `목 12월 10일 저녁` (38.3, 38.4) */
export function formatMealRefForReader(ref: MealRef): string {
  const [, month, day] = ref.date.split("-").map(Number);
  return `${WEEKDAY_SHORT[weekdayOf(ref.date)]} ${month}월 ${day}일 ${SLOT_LABELS[ref.slot]}`;
}
