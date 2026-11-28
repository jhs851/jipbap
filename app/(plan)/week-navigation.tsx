"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useOptimistic, useTransition } from "react";
import { planHref } from "./plan-href";
import { WeekNavBar } from "./week-nav-bar";
import { WeekNavigationContext } from "./week-navigation-context";
import { WeekPlanSkeleton } from "./week-plan-skeleton";

interface WeekNavigationProps {
  /** 서버가 주소로 정한 주 (resolveWeekToShow의 결과) */
  weekStart: string;
  today: string;
  /** 그 주의 식단 (서버 컴포넌트) */
  children: ReactNode;
}

/**
 * 주 이동 (docs/design.md 2.3). 버튼을 누르면 날짜 범위와 요일 줄의 날짜가 바로 바뀌고
 * 나머지는 로딩 뼈대가 된다. 앞 주의 메뉴를 새 날짜 아래에 남겨 두지 않는다.
 * 새 주의 식단은 서버가 주소(`?week=`)를 읽어 그린다. 불러오는 동안에도 다시 누를 수 있다.
 */
export function WeekNavigation({
  weekStart,
  today,
  children,
}: WeekNavigationProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [shownWeek, setShownWeek] = useOptimistic(weekStart);

  function goToWeek(week: string) {
    startTransition(() => {
      setShownWeek(week);
      // replace: 주를 넘기는 것은 뒤로 가기 기록에 쌓지 않는다 (1.1)
      router.replace(planHref({ week, pickedOn: today }), { scroll: false });
    });
  }

  const isLoadingWeek = shownWeek !== weekStart;

  return (
    <WeekNavigationContext value={{ shownWeek, today, goToWeek }}>
      <div className="flex flex-1 flex-col pt-2">
        <WeekNavBar />
        {isLoadingWeek ? (
          <WeekPlanSkeleton weekStart={shownWeek} today={today} />
        ) : (
          children
        )}
      </div>
    </WeekNavigationContext>
  );
}
