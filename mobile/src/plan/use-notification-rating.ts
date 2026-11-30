import { useEffect, useSyncExternalStore } from "react";
import { weekStartOf } from "../../../domain/date.ts";
import type { MealRating } from "../../../domain/meal-rating.ts";
import type { Slot } from "../../../domain/recipe.ts";
import {
  clearRatingRequest,
  pendingRatingRequest,
  subscribeRatingRequests,
} from "../notifications/rating-request";
import { RATING_MENU_CHANGED } from "./plan-messages";
import { usePlanNotices } from "./plan-notices-context";
import { useWeekPlan } from "./use-week-plan";

/**
 * 평가 요청 알림의 버튼으로 앱이 열리면 그 칸을 저장한다 (docs/design-v2.md 11.2 나 방식, F2-19 3·9번).
 * 알림이 먼저 그 주·요일을 보던 주로 만든다(11.3). 식단 화면이 그 주를 보이고 있을 때 저장한다.
 * - 메뉴는 **부탁한 뒤 서버에서 다시 읽은 식단**으로 비교한다 (앱이 뒤에 있던 사이 바뀌었을 수 있다).
 *   알림 뒤에 그 칸의 메뉴가 바뀌었으면 저장하지 않고 그 칸 안에 알림(warn)을 보인다 (다른 메뉴에 평가가 붙지 않게).
 * - 저장은 식단 화면의 평가 동작(rateMeal)을 그대로 쓴다: 처리 중 표시, 한 번에 하나(2.7), 결과 표시·진동·거절 문구(12.3·12.4)가 같다.
 *   지난 주(일요일 저녁 알림을 월요일에 누름)면 서버가 past_week로 거절해 그 칸 안에 12.4의 문구가 보인다.
 */
export function useNotificationRating(
  viewedWeekStart: string | null,
  rateMeal: (date: string, slot: Slot, rating: MealRating | null) => void,
): void {
  const request = useSyncExternalStore(
    subscribeRatingRequests,
    pendingRatingRequest,
  );
  const weekStart = request === null ? null : weekStartOf(request.date);
  const query = useWeekPlan(weekStart);
  const notices = usePlanNotices();
  const { refetch } = query;

  // 부탁이 오면 그 주를 다시 읽는다
  useEffect(() => {
    if (request !== null) refetch();
  }, [request, refetch]);

  useEffect(() => {
    if (request === null || viewedWeekStart !== weekStart) return;
    const fresh = query.dataUpdatedAt >= request.at && !query.isFetching;
    if (!fresh || query.data === undefined) return;
    clearRatingRequest();
    const meal = query.data.plan?.days
      .find((day) => day.date === request.date)
      ?.meals.find((candidate) => candidate.slot === request.slot);
    if (meal?.kind !== "recipe" || meal.recipe.id !== request.recipeId) {
      notices.setMealNotice(request.date, request.slot, {
        kind: "notice",
        text: RATING_MENU_CHANGED,
      });
      return;
    }
    rateMeal(request.date, request.slot, request.rating);
  }, [
    request,
    viewedWeekStart,
    weekStart,
    query.data,
    query.dataUpdatedAt,
    query.isFetching,
    notices,
    rateMeal,
  ]);
}
