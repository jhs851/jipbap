"use client";

import { createContext, use } from "react";

export type WeekNavigationValue = {
  /** 화면에 보이는 주. 주를 넘기는 순간 바뀐다 (서버 응답을 기다리지 않는다) */
  shownWeek: string;
  /** 서버가 구한 오늘 (한국 날짜) */
  today: string;
  /** 다른 주로 간다. 뒤로 가기 기록에 쌓지 않는다 (docs/design.md 1.1) */
  goToWeek: (week: string) => void;
};

export const WeekNavigationContext = createContext<WeekNavigationValue | null>(
  null,
);

export function useWeekNavigation() {
  const value = use(WeekNavigationContext);
  if (value === null) {
    throw new Error("WeekNavigation 안에서만 쓸 수 있다");
  }
  return value;
}
