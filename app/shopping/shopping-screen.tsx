import { getShoppingListView } from "@/data/shopping-list";
import { getToday } from "@/data/today";
import { resolveWeekToShow } from "@/domain/week-to-show";
import { DayChangeWatcher } from "../_components/day-change-watcher";
import { PLAN_SEARCH_PARAMS, planHref } from "../(plan)/plan-href";
import { NoConfirmedPlan } from "./no-confirmed-plan";
import { ShoppingListBoard } from "./shopping-list-board";
import { ShoppingWeekLine } from "./shopping-week-line";

interface ShoppingScreenProps {
  searchParams: PageProps<"/shopping">["searchParams"];
}

/**
 * 장보기 화면의 내용 (docs/design.md 3.1~3.7). 서버 컴포넌트다.
 *
 * 보여줄 주는 식단 화면과 같은 규칙이다 (be의 resolveWeekToShow, docs/api.md 12장): 주소의 주는
 * 같은 날 고른 것일 때만 따르고, 주가 없거나 날짜가 바뀌었으면 오늘이 속한 주다 (N4, N2, F5).
 * 오늘과 DB를 읽으므로 <Suspense> 안에 있어야 한다. 읽기가 실패하면 예외가 error.tsx(오류 화면)로 간다.
 */
export async function ShoppingScreen({ searchParams }: ShoppingScreenProps) {
  const params = await searchParams;
  const today = await getToday();
  const weekStart = resolveWeekToShow({
    weekInUrl: params[PLAN_SEARCH_PARAMS.week],
    pickedOn: params[PLAN_SEARCH_PARAMS.pickedOn],
    today,
  });
  const view = await getShoppingListView(weekStart);
  const isPast = view.period === "past";

  return (
    <div className="pb-6">
      {/* 열어 둔 탭이 날짜가 바뀐 뒤 그대로 나타나면 오늘이 속한 주로 다시 불러온다 (F5, F-12 4번) */}
      <DayChangeWatcher today={view.today} />
      <ShoppingWeekLine view={view} />
      {view.list === null ? (
        <NoConfirmedPlan
          isPast={isPast}
          planHref={planHref({ week: view.weekStart, pickedOn: view.today })}
        />
      ) : (
        <ShoppingListBoard
          // 주나 오늘이 바뀌면 앞 화면의 저장 실패 문구를 남기지 않는다 (날짜가 바뀐 뒤 돌아옴, F5)
          key={`${view.weekStart}/${view.today}`}
          weekStart={view.weekStart}
          today={view.today}
          categories={view.list.categories}
          isPast={isPast}
        />
      )}
    </div>
  );
}
