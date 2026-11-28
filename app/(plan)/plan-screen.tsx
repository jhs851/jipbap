import { Suspense } from "react";
import { getToday } from "@/data/today";
import { resolveDayToShow, resolveWeekToShow } from "@/domain/week-to-show";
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
      <Suspense
        key={weekStart}
        fallback={<WeekPlanSkeleton weekStart={weekStart} today={today} />}
      >
        <WeekPlan weekStart={weekStart} initialDay={initialDay} />
      </Suspense>
    </WeekNavigation>
  );
}
