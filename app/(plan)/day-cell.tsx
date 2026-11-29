import { weekdayOf } from "@/domain/date";
import {
  DAY_STATUS_READER_TEXT,
  DAY_STATUS_SHORT_TEXT,
  type DayStatusKind,
} from "./day-status";
import { DayStatusMark } from "./day-status-mark";
import { dayOfMonth, formatDayForReader, WEEKDAY_SHORT } from "./plan-format";

interface DayCellProps {
  date: string;
  isToday: boolean;
  isSelected: boolean;
  status: DayStatusKind | "none" | "loading";
  /** 없으면 누를 수 없는 칸이다 (식단이 없는 주, 불러오는 중) */
  onSelect?: () => void;
}

/**
 * 요일 칸 하나 (docs/design.md 2.3): 요일, 날짜 숫자, 상태 표시.
 * 고른 날은 바탕 accent, 오늘은 날짜 숫자 둘레의 동그라미로 구분된다 (색이 아니라 모양).
 */
export function DayCell({
  date,
  isToday,
  isSelected,
  status,
  onSelect,
}: DayCellProps) {
  // 보이는 글자로 시작한다: "화 1 단, 12월 1일 화요일, 단백질 부족" (1.8)
  const shortText =
    status === "none" || status === "loading"
      ? null
      : DAY_STATUS_SHORT_TEXT[status];
  const visibleText = [
    WEEKDAY_SHORT[weekdayOf(date)],
    dayOfMonth(date),
    shortText,
  ]
    .filter((part) => part !== null)
    .join(" ");
  const readerText = [
    visibleText,
    formatDayForReader(date),
    isToday && "오늘",
    status === "none" && "식단 없음",
    status !== "none" && status !== "loading" && DAY_STATUS_READER_TEXT[status],
    isSelected && "선택됨",
  ]
    .filter(Boolean)
    .join(", ");

  const content = (
    <>
      <span className="sr-only">{readerText}</span>
      <span aria-hidden="true" className="text-micro">
        {WEEKDAY_SHORT[weekdayOf(date)]}
      </span>
      <span
        aria-hidden="true"
        className={`flex size-6 items-center justify-center rounded-full font-bold text-label tabular-nums ${
          isToday
            ? `border-1.5 ${isSelected ? "border-on-accent" : "border-accent"}`
            : ""
        }`}
      >
        {dayOfMonth(date)}
      </span>
      <DayStatusMark kind={status} isSelected={isSelected} />
    </>
  );

  const cellClass = `flex h-17 w-full flex-col items-center justify-center rounded-control border ${
    isSelected
      ? "border-transparent bg-accent text-on-accent"
      : "border-line bg-surface text-ink"
  }`;

  if (onSelect === undefined) {
    return <div className={cellClass}>{content}</div>;
  }

  return (
    <button
      type="button"
      className={`pressable ${cellClass}`}
      onClick={onSelect}
    >
      {content}
    </button>
  );
}
