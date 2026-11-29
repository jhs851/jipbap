/**
 * 알림에 실어 두는 "누르면 열 곳" (docs/design-v2.md 11.3). 알림을 예약할 때 content.data에 넣고, 누르면 꺼내 쓴다.
 * 모양: `{ planDay: { kind: "today" } }` 또는 `{ planDay: { kind: "day", weekStart, day } }`.
 */
import { isDateString, isWeekStart } from "../../../domain/date.ts";
import type { PlanDayRequest } from "../navigation/plan-day-request";

export type NotificationTargetData = { planDay: PlanDayRequest };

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
