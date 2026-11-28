import { addDays, weekStartOf } from "@/domain/date";
import { formatDayShort, formatWeekdayFirstForReader } from "./plan-format";

interface DayNavProps {
  selectedDay: string;
  onSelect: (date: string) => void;
}

const DAY_NAV_BUTTON =
  "pressable flex h-11 items-center text-ink-muted text-label tabular-nums";

/**
 * 날 이동 줄 (docs/design.md 2.4). 요일 줄에서 그 날을 누른 것과 똑같이 동작하고 주를 넘기지 않는다.
 * 스크린리더 이름은 "이전 날, 화 12.1, 화요일 12월 1일"이다. 보이는 글자를 이름 안에 넣었다 (WCAG 2.5.3).
 * 월요일에는 왼쪽, 일요일에는 오른쪽 버튼이 없다 (자리는 남는다). 누르는 영역은 줄의 절반 × 44.
 */
export function DayNav({ selectedDay, onSelect }: DayNavProps) {
  const weekStart = weekStartOf(selectedDay);
  const previous = addDays(selectedDay, -1);
  const next = addDays(selectedDay, 1);
  const hasPrevious = selectedDay !== weekStart;
  const hasNext = selectedDay !== addDays(weekStart, 6);

  return (
    <div className="grid h-11 grid-cols-2 px-4">
      {hasPrevious ? (
        <button
          type="button"
          className={`${DAY_NAV_BUTTON} justify-start`}
          onClick={() => onSelect(previous)}
        >
          <span className="sr-only">이전 날, </span>
          <span aria-hidden="true">‹&nbsp;</span>
          {formatDayShort(previous)}
          <span className="sr-only">
            , {formatWeekdayFirstForReader(previous)}
          </span>
        </button>
      ) : (
        <span />
      )}
      {hasNext && (
        <button
          type="button"
          className={`${DAY_NAV_BUTTON} justify-end`}
          onClick={() => onSelect(next)}
        >
          <span className="sr-only">다음 날, </span>
          {formatDayShort(next)}
          <span aria-hidden="true">&nbsp;›</span>
          <span className="sr-only">, {formatWeekdayFirstForReader(next)}</span>
        </button>
      )}
    </div>
  );
}
