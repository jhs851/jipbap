import { useEffect } from "react";
import { addDays, weekStartOf } from "../../../domain/date.ts";
import { useMealDoneTimes } from "../meal-times/meal-done-times";
import { TODAY_LINK } from "../navigation/plan-day-request";
import { useWeekPlan } from "../plan/use-week-plan";
import { useViewedWeek } from "../viewed-week/viewed-week-context";
import { buildTodayTimeline } from "./build-today-timeline";
import { pushTodayTimeline } from "./push-today-timeline";
import { widgetPalette } from "./widget-palette";

/**
 * 앱이 읽은 이번 주·다음 주 식단으로 위젯 타임라인을 다시 만든다 (docs/design-v2.md 10장, F2-15·F2-16).
 * 화면에는 아무것도 그리지 않는다.
 *
 * - 언제: 두 주의 식단 값이 바뀔 때마다. 교체·새로 짜기·확정·외식 표시 뒤에는 그 주를 다시 읽으므로(plan-refresh.ts)
 *   그때 바뀐다. 앱이 다시 나타나면 TanStack Query가 두 주를 다시 읽는다(앱 밖에서 바뀐 식단, F2-16 3번).
 *   점심·저녁 시각이 바뀌어도 다시 만든다.
 * - 다음 주도 읽는 이유: 일요일 밤 자정을 넘어 월요일이 되어도 앱을 열지 않고 다음 주 월요일이 보이게 (F2-16 5번).
 * - 오늘은 폰 날짜가 아니라 서버의 오늘(보던 주와 같은 값, 1.3)이다.
 * - 읽기에 실패한 주는 넘기지 않는다. 이번 주를 못 읽었으면 위젯은 전에 넘긴 값 그대로다.
 */
export function TodayWidgetSync() {
  const today = useViewedWeek().viewed?.today ?? null;
  const thisWeekStart = today === null ? null : weekStartOf(today);
  const nextWeekStart =
    thisWeekStart === null ? null : addDays(thisWeekStart, 7);
  const thisWeek = useWeekPlan(thisWeekStart).data;
  const nextWeek = useWeekPlan(nextWeekStart).data;
  const { lunch, dinner } = useMealDoneTimes();

  useEffect(() => {
    if (thisWeek === undefined) return;
    pushTodayTimeline(
      buildTodayTimeline({
        now: new Date(),
        today: thisWeek.today,
        weeks: nextWeek === undefined ? [thisWeek] : [thisWeek, nextWeek],
        mealDoneTimes: { lunch, dinner },
        palette: widgetPalette,
        link: TODAY_LINK,
      }),
    );
  }, [thisWeek, nextWeek, lunch, dinner]);

  return null;
}
