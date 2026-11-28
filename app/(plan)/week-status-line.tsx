import { Lock } from "lucide-react";
import { ThisWeekButton } from "./this-week-button";

interface WeekStatusLineProps {
  /** `이번 주 · 초안` 같은 글자. 불러오는 중에는 null (자리만 차지한다) */
  text: string | null;
  isPast: boolean;
  isCurrentWeek: boolean;
}

/**
 * 주 상태 줄 (docs/design.md 2.3). 이번 주가 아닌 주에서만 오른쪽에 "이번 주로" 버튼이 나오고
 * 줄 높이가 32가 되며 글자가 왼쪽 정렬로 바뀐다.
 */
export function WeekStatusLine({
  text,
  isPast,
  isCurrentWeek,
}: WeekStatusLineProps) {
  const statusText = text !== null && (
    <p className="flex items-center gap-1 text-caption text-ink-muted">
      {isPast && <Lock aria-hidden="true" className="size-3.5 shrink-0" />}
      {isPast ? `${text} · 보기 전용` : text}
    </p>
  );

  if (isCurrentWeek) {
    return (
      <div className="flex h-5 items-center justify-center px-4">
        {statusText}
      </div>
    );
  }

  return (
    <div className="flex h-8 items-center justify-between gap-2 px-4">
      {statusText || <span />}
      <ThisWeekButton />
    </div>
  );
}
