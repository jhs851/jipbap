import type { QueryClient } from "@tanstack/react-query";
import { weekPlanQueryKey } from "./use-week-plan";

/** 쓰기가 모두 공유하는 열쇠. 진행 중인 쓰기가 있는지(한 번에 하나, 2.7) 이것으로 센다. */
export const PLAN_WRITE_KEY = ["plan-write"] as const;

/**
 * 저장이 끝난 뒤 그 주 식단을 다시 읽고(끝날 때까지 기다린다: 결과가 화면에 보이는 순간에 진동을 내기 위해, 1.10),
 * 장보기 등 그 주를 쓰는 다른 곳도 무효로 한다 (2.7).
 */
export async function refreshAfterPlanWrite(
  queryClient: QueryClient,
  weekStart: string,
): Promise<void> {
  queryClient.invalidateQueries({ queryKey: ["shopping-list"] });
  await queryClient.invalidateQueries({
    queryKey: weekPlanQueryKey(weekStart),
  });
}
