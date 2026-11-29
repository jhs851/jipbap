/**
 * 식단 화면의 주소. 보던 주와 고른 요일을 주소에 싣는다 (F5, N8, docs/stack.md 10.7).
 *
 * - `week`: 보던 주의 월요일
 * - `day`: 고른 요일의 날짜. 없으면 그 주의 기본 요일 (이번 주는 오늘, 다른 주는 월요일)
 * - `on`: 위 둘을 고른 날 (한국 날짜). 오늘과 다르면 서버가 주소의 주와 요일을 버리고 오늘이 속한 주를 보인다
 * - `swap`: 교체 시트가 열린 끼니 (`lunch` 등). 고른 요일의 그 끼니다. 뒤로 가기로 닫히고 다시 로드돼도 열린 채다 (1.10)
 *
 * 주소를 읽고 판단하는 일은 be의 resolveWeekToShow·resolveDayToShow가 한다 (docs/api.md 12장).
 */
import type { Slot } from "@/domain/recipe";

export const PLAN_SEARCH_PARAMS = {
  week: "week",
  day: "day",
  pickedOn: "on",
  swap: "swap",
} as const;

type PlanHrefInput = {
  week: string;
  day?: string;
  pickedOn: string;
  swap?: Slot;
};

export function planHref({ week, day, pickedOn, swap }: PlanHrefInput) {
  const params = new URLSearchParams({ [PLAN_SEARCH_PARAMS.week]: week });
  if (day !== undefined) params.set(PLAN_SEARCH_PARAMS.day, day);
  params.set(PLAN_SEARCH_PARAMS.pickedOn, pickedOn);
  if (swap !== undefined) params.set(PLAN_SEARCH_PARAMS.swap, swap);
  return `/?${params.toString()}`;
}
