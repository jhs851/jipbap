import { weekDates } from "@/domain/date";
import type { DayView } from "@/domain/week-plan-view";
import { DayCell } from "./day-cell";
import { dayStatusKindOf } from "./day-status";

interface DayRowProps {
  weekStart: string;
  today: string;
  /** 그 주의 7일. 식단이 없는 주면 null, 불러오는 중이면 "loading" */
  days: readonly DayView[] | null | "loading";
  selectedDay: string | null;
  onSelect?: (date: string) => void;
}

/**
 * 요일 줄 (docs/design.md 2.3). 월~일 7칸, 좌우 여백 12, 칸 사이 4.
 * 식단이 없는 주와 불러오는 중에는 누를 수 없고 고른 날 표시도 없다. 오늘 동그라미는 그대로 보인다.
 */
export function DayRow({
  weekStart,
  today,
  days,
  selectedDay,
  onSelect,
}: DayRowProps) {
  const dayViews = Array.isArray(days) ? days : null;

  return (
    <ul className="grid grid-cols-7 gap-1 px-3">
      {weekDates(weekStart).map((date) => {
        const day = dayViews?.find((view) => view.date === date);
        const status =
          days === "loading"
            ? "loading"
            : day === undefined
              ? "none"
              : dayStatusKindOf(day.verdict);
        const canSelect = day !== undefined && onSelect !== undefined;

        return (
          <li key={date}>
            <DayCell
              date={date}
              isToday={date === today}
              isSelected={canSelect && date === selectedDay}
              status={status}
              onSelect={canSelect ? () => onSelect(date) : undefined}
            />
          </li>
        );
      })}
    </ul>
  );
}
