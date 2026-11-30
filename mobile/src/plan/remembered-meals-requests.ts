/**
 * 기억해 둔 일정 API (docs/api-v2.md 4.8, B2-31): 주별 읽기와 끼니 하나 지우기.
 * 기억이 생기는 길은 대화 입력의 적용뿐이다. 앱은 보고 지운다.
 */
import { useQuery } from "@tanstack/react-query";
import type {
  RememberedMealsSuccess,
  UpcomingRememberedMealsSuccess,
} from "../../../domain/api-responses.ts";
import type { Slot } from "../../../domain/recipe.ts";
import type {
  ForgetRememberedMealResult,
  RememberedMeal,
} from "../../../domain/remembered-meal.ts";
import { type ApiResult, requestApi } from "../api/request-api";

export const REMEMBERED_MEALS_QUERY_KEY = ["remembered-meals"] as const;

type Refusal = Extract<ForgetRememberedMealResult, { ok: false }>;

export type ForgetOutcome = ApiResult<
  Extract<ForgetRememberedMealResult, { ok: true }>,
  Refusal
>;

async function fetchRememberedMeals(
  weekStart: string,
): Promise<readonly RememberedMeal[]> {
  const result = await requestApi<RememberedMealsSuccess>(
    `/api/weeks/${weekStart}/remembered-meals`,
  );
  if (result.kind !== "success") {
    throw new Error(`기억해 둔 일정을 불러오지 못했다: ${weekStart}`);
  }
  return result.body.view;
}

/**
 * 그 주의 기억해 둔 일정. 식단과 따로 읽는다 (api-v2 4.8, 17.4).
 * planReadAt(그 주 식단을 읽은 때)가 바뀌면 함께 다시 읽는다: 당겨서 새로 고침, 다시 나타남, 새로 짜기 뒤 (17.4).
 * 다시 읽는 동안에는 앞 값을 그대로 보인다 (뼈대 없음).
 */
export function useRememberedMeals(
  weekStart: string,
  planReadAt: number,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...REMEMBERED_MEALS_QUERY_KEY, weekStart, planReadAt],
    queryFn: () => fetchRememberedMeals(weekStart),
    enabled,
    // 같은 주를 다시 읽는 동안만 앞 값 (다른 주의 일정을 잠깐이라도 보이지 않는다)
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === weekStart ? previous : undefined,
  });
}

async function fetchUpcomingRememberedMeals(): Promise<
  UpcomingRememberedMealsSuccess["view"]
> {
  const result = await requestApi<UpcomingRememberedMealsSuccess>(
    "/api/remembered-meals",
  );
  if (result.kind !== "success") {
    throw new Error("앞으로의 기억해 둔 일정을 불러오지 못했다");
  }
  return result.body.view;
}

/**
 * 오늘이 든 주부터 뒤의 기억을 주마다 (api-v2 4.8 B-7). "다른 주에도 기억해 둔 일정" 줄에 쓴다 (22.5).
 * 보고 있는 주의 식단을 다시 읽으면(planReadAt) 함께 다시 읽는다. 다시 읽는 동안에는 앞 값을 보인다.
 */
export function useUpcomingRememberedMeals(planReadAt: number) {
  return useQuery({
    queryKey: [...REMEMBERED_MEALS_QUERY_KEY, "upcoming", planReadAt],
    queryFn: fetchUpcomingRememberedMeals,
    placeholderData: (previous) => previous,
  });
}

export function forgetRememberedMeal(
  date: string,
  slot: Slot,
): Promise<ForgetOutcome> {
  return requestApi(`/api/remembered-meals/${date}/${slot}`, {
    method: "DELETE",
    rejectionReasons: ["invalid_input"],
  });
}
