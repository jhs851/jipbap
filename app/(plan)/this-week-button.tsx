"use client";

import { weekStartOf } from "@/domain/date";
import { useWeekNavigation } from "./week-navigation-context";

/**
 * "이번 주로" (docs/design.md 2.3). 보조 버튼 모양, 보이는 높이 32, 누르는 영역 44.
 * 누르면 오늘이 속한 주로 가고 오늘이 골라진다 (주소에 요일을 싣지 않으면 서버가 오늘을 고른다).
 */
export function ThisWeekButton() {
  const { today, goToWeek } = useWeekNavigation();

  return (
    <button
      type="button"
      className="pressable hit-area-44 relative h-8 shrink-0 rounded-control bg-surface-muted px-3 font-semibold text-caption text-ink"
      onClick={() => goToWeek(weekStartOf(today))}
    >
      이번 주로
    </button>
  );
}
