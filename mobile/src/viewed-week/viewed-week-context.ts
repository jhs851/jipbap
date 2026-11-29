import { createContext, use } from "react";
import type { StoredViewedWeek } from "./viewed-week-storage";

export type ViewedWeekValue = {
  /** 보던 주·고른 요일과 서버의 오늘. 앱이 뜬 뒤 서버의 답을 받기 전에는 null */
  viewed: (StoredViewedWeek & { today: string }) | null;
  /** resolving: 처음 묻는 중, ready: 정해짐, failed: 처음 묻기가 실패해 보일 주가 없음 */
  phase: "resolving" | "ready" | "failed";
  /** 처음 묻기가 실패했을 때 다시 묻는다 */
  retry: () => void;
  /** 그 주로 간다. 이번 주면 오늘, 다른 주면 월요일이 골라진다 */
  goToWeek: (weekStart: string) => void;
  /** 지금 주 안의 날을 고른다 */
  pickDay: (date: string) => void;
};

export const ViewedWeekContext = createContext<ViewedWeekValue | null>(null);

export function useViewedWeek(): ViewedWeekValue {
  const value = use(ViewedWeekContext);
  if (value === null) {
    throw new Error("ViewedWeekProvider 안에서만 쓴다.");
  }
  return value;
}
