/**
 * v2 4-B 기억해 둔 일정 (B2-31·B2-32, v2 Q30 B, decisions.md 178행). 값·타입·판단하는 순수 함수만 둔다.
 *
 * - 다음 주 식단이 아직 없을 때 대화로 말한 외식·스킵을 기억해 두었다가, 그 주 식단을 **처음** 만들 때
 *   (일요일 초안 B2-15, 또는 손으로 새로 짜기 B2-03) 그 칸을 외식·스킵으로 둔다.
 * - 기억해 둘 수 있는 것: 오늘 이후의 끼니, 오늘이 든 주부터 4주 뒤의 주까지 (B-7, 2026-11-30 결정 행의 가정. 전에는 다음 주까지),
 *   식단이 아직 없는 주, 치팅이 아닌 칸.
 * - 기억은 대화 입력의 적용(B2-21)으로만 생긴다. 앱에서는 보고 지운다 (po 판단).
 * - 식단을 만들 때 반영한 일정은 지운다. 그때 치팅 칸이 돼 반영하지 못한 일정은 unappliedReason을 달아 남겨 두어
 *   앱이 알릴 수 있게 한다 (B2-32 3번). 지우는 것은 사람이다.
 */
import { addDays, weekdayOf, weekStartOf } from "./date.ts";
import type { FixedMeal, MealRef } from "./plan.ts";
import type { Settings } from "./settings.ts";

/** 기억해 둔 일정 하나. */
export type RememberedMeal = MealRef & {
  kind: FixedMeal["kind"];
  /** null이면 아직 반영 전. "cheat_cell"이면 식단을 만들 때 치팅 칸이라 반영하지 못했다. */
  unappliedReason: "cheat_cell" | null;
};

/**
 * 기억해 두기가 거절되는 사유.
 * - invalid_input: 날짜·끼니·kind의 모양이 틀림
 * - past_meal: 오늘보다 앞의 끼니다
 * - too_far_ahead: 4주 뒤의 주보다 뒤다 (REMEMBER_WEEKS_AHEAD)
 * - plan_exists: 그 주에 이미 식단이 있다 (그때는 그 칸을 바로 외식·스킵으로 표시한다, 4.5)
 * - cheat_cell: 설정의 치팅 칸이다
 */
export const REMEMBER_REFUSALS = [
  "invalid_input",
  "past_meal",
  "too_far_ahead",
  "plan_exists",
  "cheat_cell",
] as const;
export type RememberRefusal = (typeof REMEMBER_REFUSALS)[number];

/** 기억해 둘 수 있는 가장 먼 주: 오늘이 든 주에서 몇 주 뒤까지인가 (B-7 가정 4주. 오늘이 12-02면 12-28 주의 일요일 2027-01-03까지). */
export const REMEMBER_WEEKS_AHEAD = 4;

/** 기억해 둘 수 있는 마지막 주의 월요일. */
export function lastRememberWeekStart(today: string): string {
  return addDays(weekStartOf(today), 7 * REMEMBER_WEEKS_AHEAD);
}

export type RememberMealOutResult =
  | { ok: true }
  | { ok: false; reason: RememberRefusal };

/** 지우기. 기억이 없던 끼니를 지워도 ok다. */
export type ForgetRememberedMealResult =
  | { ok: true }
  | { ok: false; reason: "invalid_input" };

/** 날짜·설정만으로 정해지는 거절 (식단이 있는지는 data/가 본다). 기억해 둘 수 있으면 null. */
export function rememberLockOf(
  target: MealRef,
  today: string,
  settings: Pick<Settings, "cheatWeekday" | "cheatSlot">,
): Exclude<RememberRefusal, "invalid_input" | "plan_exists"> | null {
  if (target.date < today) return "past_meal";
  if (weekStartOf(target.date) > lastRememberWeekStart(today)) {
    return "too_far_ahead";
  }
  if (
    weekdayOf(target.date) === settings.cheatWeekday &&
    target.slot === settings.cheatSlot
  ) {
    return "cheat_cell";
  }
  return null;
}

/**
 * 식단을 처음 만들 때 기억을 나눈다 (B2-32). 아직 반영 전인 기억 가운데 지금 설정의 치팅 칸이 아닌 것은 고정 끼니(규칙 7)로,
 * 치팅 칸이 된 것은 반영하지 못한 것으로 나눈다 (3번: 기억한 뒤 치팅을 그 칸으로 바꾼 경우).
 */
export function splitRememberedForPlan(
  remembered: readonly RememberedMeal[],
  settings: Pick<Settings, "cheatWeekday" | "cheatSlot">,
): { fixedMeals: FixedMeal[]; unapplied: MealRef[] } {
  const fixedMeals: FixedMeal[] = [];
  const unapplied: MealRef[] = [];
  for (const meal of remembered) {
    if (meal.unappliedReason !== null) continue;
    const isCheat =
      weekdayOf(meal.date) === settings.cheatWeekday &&
      meal.slot === settings.cheatSlot;
    if (isCheat) unapplied.push({ date: meal.date, slot: meal.slot });
    else fixedMeals.push({ date: meal.date, slot: meal.slot, kind: meal.kind });
  }
  return { fixedMeals, unapplied };
}
