import { addDays, weekStartOf } from "../../../domain/date.ts";
import type { WeekPlanView } from "../../../domain/week-plan-view.ts";
import { useViewedWeek } from "../viewed-week/viewed-week-context";
import { useWeekPlan } from "./use-week-plan";

/**
 * 오늘이 속한 주와 다음 주의 식단 (보던 주와 상관없이). 위젯 타임라인(10장)과 알림 예약(11.1)이 쓴다.
 * 오늘은 폰 날짜가 아니라 서버의 오늘(보던 주와 같은 값, 1.3)이다. 식단 화면과 같은 캐시 열쇠라 그 주를 보고 있으면 다시 부르지 않는다.
 * 아직 읽지 못했거나 읽기에 실패한 주는 undefined.
 */
export function useThisAndNextWeek(): {
  thisWeek: WeekPlanView | undefined;
  nextWeek: WeekPlanView | undefined;
} {
  const today = useViewedWeek().viewed?.today ?? null;
  const thisWeekStart = today === null ? null : weekStartOf(today);
  const nextWeekStart =
    thisWeekStart === null ? null : addDays(thisWeekStart, 7);
  return {
    thisWeek: useWeekPlan(thisWeekStart).data,
    nextWeek: useWeekPlan(nextWeekStart).data,
  };
}
