import { useIsMutating } from "@tanstack/react-query";
import { PLAN_WRITE_KEY } from "./plan-refresh";

/** 식단 화면의 저장이 하나라도 진행 중인지 (2.7 "한 번에 하나": 그동안 모든 저장 단추를 누를 수 없다). */
export function usePlanBusy(): boolean {
  return useIsMutating({ mutationKey: PLAN_WRITE_KEY }) > 0;
}
