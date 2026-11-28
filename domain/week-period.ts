/**
 * 어떤 주가 오늘을 기준으로 과거 주인지, 이번 주인지, 미래 주인지 (docs/tickets.md 공통 용어, N1).
 * 화면이 날짜를 따로 계산하지 않게 주간 식단과 함께 내려준다 (B-13 12번).
 */
import { daysBetween, weekStartOf } from "./date.ts";

/** 과거 주(일요일이 오늘보다 앞선 주) / 이번 주(오늘이 속한 주) / 미래 주(월요일이 오늘보다 뒤인 주). */
export const WEEK_PERIODS = ["past", "current", "future"] as const;
export type WeekPeriod = (typeof WEEK_PERIODS)[number];

/** 오늘이 속한 주에서 몇 주 떨어져 있나. 이번 주 0, 다음 주 1, 지난주 -1. weekStart는 월요일이다. */
export function weeksFromToday(weekStart: string, today: string): number {
  return daysBetween(weekStartOf(today), weekStart) / 7;
}

export function weekPeriodOf(weekStart: string, today: string): WeekPeriod {
  const offset = weeksFromToday(weekStart, today);
  if (offset < 0) return "past";
  return offset === 0 ? "current" : "future";
}
