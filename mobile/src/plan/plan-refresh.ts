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

/**
 * 진행 중인 쓰기가 없을 때만 run을 부른다 (2.7 "한 번에 하나", 공통 조건 "빠르게 두 번 누르면 한 번만").
 * 단추의 누를 수 없음 표시는 다음 그리기 때 반영되므로, 그 사이에 들어온 두 번째 누름을 여기서 막는다.
 * useMutation의 mutate는 부른 자리에서 바로 진행 중으로 기록되어 isMutating이 곧바로 센다.
 */
export function whenNoPlanWrite(queryClient: QueryClient, run: () => void) {
  if (queryClient.isMutating({ mutationKey: PLAN_WRITE_KEY }) > 0) return;
  run();
}

/**
 * 쓰기가 예상 못 한 오류(시간 초과 등)로 끝났을 때: 서버에서는 저장됐을 수도 있으므로 그 주의 식단과 장보기를 조용히 다시 읽는다
 * (docs/design-v2.md 1.17). 기다리지 않고 진동도 없다. 다시 읽은 값이 저장된 모습이면 그 값이 보인다 (문구는 남는다).
 */
export function rereadAfterUncertainWrite(
  queryClient: QueryClient,
  weekStart: string,
): void {
  queryClient.invalidateQueries({ queryKey: weekPlanQueryKey(weekStart) });
  queryClient.invalidateQueries({ queryKey: ["shopping-list"] });
}
