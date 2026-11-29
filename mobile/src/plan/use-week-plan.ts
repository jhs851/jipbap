import { useQuery } from "@tanstack/react-query";
import type { WeekPlanSuccess } from "../../../domain/api-responses.ts";
import type { WeekPlanView } from "../../../domain/week-plan-view.ts";
import { requestApi } from "../api/request-api";

/** 한 주 식단의 캐시 열쇠. 쓰기 뒤 무효화(F2-04~06)와 장보기·위젯이 같은 열쇠를 쓴다. */
export function weekPlanQueryKey(weekStart: string) {
  return ["week-plan", weekStart] as const;
}

async function fetchWeekPlan(weekStart: string): Promise<WeekPlanView> {
  const result = await requestApi<WeekPlanSuccess>(
    `/api/weeks/${weekStart}/plan`,
  );
  if (result.kind !== "success") {
    throw new Error(`식단을 불러오지 못했다: ${weekStart}`);
  }
  return result.body.view;
}

/**
 * 한 주 식단 (`GET /api/weeks/{weekStart}/plan`, docs/api-v2.md 4.1). 합계·판정·과거 주 여부는 서버 값을 그대로 쓴다.
 * 주가 아직 정해지지 않았으면(null) 부르지 않는다.
 */
export function useWeekPlan(weekStart: string | null) {
  return useQuery({
    queryKey: weekPlanQueryKey(weekStart ?? ""),
    queryFn: () => fetchWeekPlan(weekStart ?? ""),
    enabled: weekStart !== null,
  });
}
