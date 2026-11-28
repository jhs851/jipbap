"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays } from "@/domain/date";
import { formatWeekRange } from "./plan-format";
import { useWeekNavigation } from "./week-navigation-context";

const ARROW_BUTTON =
  "pressable flex size-11 shrink-0 items-center justify-center text-ink";

/** 주 이동 줄 (docs/design.md 2.3): ‹ 날짜 범위 › */
export function WeekNavBar() {
  const { shownWeek, today, goToWeek } = useWeekNavigation();

  return (
    <div className="flex h-11 items-center justify-between px-4">
      <button
        type="button"
        aria-label="이전 주"
        className={ARROW_BUTTON}
        onClick={() => goToWeek(addDays(shownWeek, -7))}
      >
        <ChevronLeft aria-hidden="true" className="size-5" />
      </button>
      <h2 className="text-heading tabular-nums">
        {formatWeekRange(shownWeek, today)}
      </h2>
      <button
        type="button"
        aria-label="다음 주"
        className={ARROW_BUTTON}
        onClick={() => goToWeek(addDays(shownWeek, 7))}
      >
        <ChevronRight aria-hidden="true" className="size-5" />
      </button>
    </div>
  );
}
