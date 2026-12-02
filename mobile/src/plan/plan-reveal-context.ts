import { createContext, use } from "react";
import type { HostInstance } from "react-native";

/**
 * 칸 안 알림 줄이 화면에 다 보이도록 스크롤하는 함수 (design-v3 38.5 "그 칸의 알림 줄 아래 끝까지").
 * 식단 화면(좁은 배치)이 준다. 넓은 배치·테스트처럼 주는 곳이 없으면 null (스크롤하지 않는다).
 */
export const PlanRevealContext = createContext<
  ((view: HostInstance) => void) | null
>(null);

export function usePlanReveal(): ((view: HostInstance) => void) | null {
  return use(PlanRevealContext);
}
