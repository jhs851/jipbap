/**
 * 알림에 실어 두는 "누르면 열 곳" (docs/design-v2.md 11.3). 알림을 예약할 때 content.data에 넣고, 누르면 꺼내 쓴다.
 * 모양: `{ planDay: { kind: "today" } }` 또는 `{ planDay: { kind: "day", weekStart, day } }`.
 * 평가 요청 알림(N4·N5)은 어느 칸의 어느 레시피에 대한 요청인지 `ratedMeal`도 싣는다 (11.2: 알림 뒤 메뉴가 바뀌었으면 저장하지 않는다).
 */
import { isDateString, isWeekStart } from "../../../domain/date.ts";
import type { PlanDayRequest } from "../navigation/plan-day-request";

/** 평가 요청 알림이 가리키는 칸과 예약할 때의 레시피 */
export type RatedMeal = {
  date: string;
  slot: "lunch" | "dinner";
  recipeId: number;
};

export type NotificationTargetData = {
  planDay: PlanDayRequest;
  ratedMeal?: RatedMeal;
};

/** 알림 data에서 열 곳을 꺼낸다. 모르는 모양이면 null (앱만 열린다) */
export function planDayOfNotification(data: unknown): PlanDayRequest | null {
  if (typeof data !== "object" || data === null) return null;
  const planDay: unknown = (data as Record<string, unknown>).planDay;
  if (typeof planDay !== "object" || planDay === null) return null;
  const record = planDay as Record<string, unknown>;
  if (record.kind === "today") return { kind: "today" };
  if (
    record.kind === "day" &&
    isWeekStart(record.weekStart) &&
    isDateString(record.day)
  ) {
    return { kind: "day", weekStart: record.weekStart, day: record.day };
  }
  return null;
}

/** 평가 요청 알림의 칸. 평가 요청이 아니거나 모르는 모양이면 null */
export function ratedMealOfNotification(data: unknown): RatedMeal | null {
  if (typeof data !== "object" || data === null) return null;
  const ratedMeal: unknown = (data as Record<string, unknown>).ratedMeal;
  if (typeof ratedMeal !== "object" || ratedMeal === null) return null;
  const record = ratedMeal as Record<string, unknown>;
  if (
    isDateString(record.date) &&
    (record.slot === "lunch" || record.slot === "dinner") &&
    typeof record.recipeId === "number" &&
    Number.isInteger(record.recipeId)
  ) {
    return { date: record.date, slot: record.slot, recipeId: record.recipeId };
  }
  return null;
}
