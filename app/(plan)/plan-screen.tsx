import { Suspense } from "react";
import { getToday } from "@/data/today";
import { resolveDayToShow, resolveWeekToShow } from "@/domain/week-to-show";
import { DayChangeWatcher } from "../_components/day-change-watcher";
import { PLAN_SEARCH_PARAMS } from "./plan-href";
import { WeekNavigation } from "./week-navigation";
import { WeekPlan } from "./week-plan";
import { WeekPlanSkeleton } from "./week-plan-skeleton";

interface PlanScreenProps {
  searchParams: PageProps<"/">["searchParams"];
}

/**
 * 주소에서 보여줄 주와 고른 요일을 정한다 (be의 resolveWeekToShow·resolveDayToShow, docs/api.md 12장).
 * 주소 값이 틀렸거나 다른 날에 고른 것이면 오늘이 속한 주와 오늘이 된다 (N2, F5).
 *
 * 주가 바뀌면 key가 바뀌어 새 <Suspense>가 되므로, 앞 주의 메뉴 대신 로딩 뼈대가 보인다 (2.3).
 * 오늘이 바뀌어도 key가 바뀐다: 날짜가 바뀐 뒤 같은 주가 보이더라도 고른 요일이 오늘로 돌아온다 (N8, F-12 7번).
 * 열어 둔 탭이 날짜가 바뀐 뒤 그대로 나타나면 DayChangeWatcher가 다시 불러온다 (F5).
 */
export async function PlanScreen({ searchParams }: PlanScreenProps) {
  const params = await searchParams;
  const today = await getToday();
  const pickedOn = params[PLAN_SEARCH_PARAMS.pickedOn];
  const weekStart = resolveWeekToShow({
    weekInUrl: params[PLAN_SEARCH_PARAMS.week],
    pickedOn,
    today,
  });
  const initialDay = resolveDayToShow({
    weekStart,
    dayInUrl: params[PLAN_SEARCH_PARAMS.day],
    pickedOn,
    today,
  });

  return (
    <WeekNavigation weekStart={weekStart} today={today}>
      <DayChangeWatcher today={today} />
      <Suspense
        key={`${weekStart}/${today}`}
        fallback={<WeekPlanSkeleton weekStart={weekStart} today={today} />}
      >
        <WeekPlan weekStart={weekStart} initialDay={initialDay} />
      </Suspense>
    </WeekNavigation>
  );
}
