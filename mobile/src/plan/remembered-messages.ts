/**
 * 기억해 둔 일정의 문구 (docs/design-v2.md 17장). 명세의 굵은 글자 그대로다.
 */

import type { Slot } from "../../../domain/recipe.ts";
import { formatDayShort, SLOT_LABELS } from "./plan-format";

export const REMEMBERED_HEADER = "기억해 둔 일정";
export const REMEMBERED_FOOTER =
  "이 주 식단을 처음 만들 때(그 전 일요일 오후 3시 자동 초안 또는 새로 짜기) 이 끼니들을 외식·스킵으로 표시합니다. 더하려면 말로 시키기를 씁니다.";
export const FORGET = "지우기";
export const FORGETTING = "지우는 중…";
/** 22.5: 다른 주의 기억 줄 머리 */
export const OTHER_WEEKS_REMEMBERED = "다른 주에도 기억해 둔 일정이 있습니다:";
export const REMEMBERED_LOAD_FAILED = "기억해 둔 일정을 불러오지 못했습니다.";
export const FORGET_REFUSED =
  "지금은 할 수 없는 동작입니다. 화면을 아래로 당겨 새로 고친 뒤 다시 시도해 주세요.";
export const KIND_LABELS = { eat_out: "외식", skip: "스킵" } as const;

/** `수 12.9 저녁` (1.13) */
export function rememberedMealLabel(date: string, slot: Slot): string {
  return `${formatDayShort(date)} ${SLOT_LABELS[slot]}`;
}

/** 17.5: 표시하지 못한 일정 (여럿이면 끼니를 쉼표로) */
export function unappliedNotice(meals: string[], cheat: boolean): string {
  return cheat
    ? `기억해 둔 일정 중 ${meals.join(", ")}은 치팅밀이라 표시하지 못했습니다.`
    : `기억해 둔 일정 중 ${meals.join(", ")}은 표시하지 못했습니다.`;
}
