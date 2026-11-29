import { weekStartOf } from "@/domain/date";
import { DayRow } from "./day-row";
import { WeekStatusLine } from "./week-status-line";

interface WeekPlanSkeletonProps {
  weekStart: string;
  today: string;
}

const BLOCK = "motion-safe:animate-skeleton bg-surface-muted";

/**
 * 한 주를 불러오는 동안 (docs/design.md 2.7의 로딩). 요일 줄의 요일·날짜와 오늘 동그라미는 바로 보이고,
 * 상태 표시 자리, 요약 자리(48), 카드 3장 자리(126 × 3)가 로딩 뼈대다.
 * 카드 자리는 실제 카드의 바깥 높이와 같다: 테두리 안쪽 124에 투명한 테두리 1px을 위아래로 더한다 (1.5의 "적힌 높이와 테두리"). 버튼 줄 자리는 높이만 차지한다.
 * 주 상태 줄은 글자 없이 높이만 차지하고, 이번 주가 아니면 "이번 주로" 버튼은 바로 보인다.
 */
export function WeekPlanSkeleton({ weekStart, today }: WeekPlanSkeletonProps) {
  return (
    <>
      <p role="status" className="sr-only">
        불러오는 중
      </p>
      <WeekStatusLine
        text={null}
        isPast={false}
        isCurrentWeek={weekStart === weekStartOf(today)}
      />
      <div className="mt-2">
        <DayRow
          weekStart={weekStart}
          today={today}
          days="loading"
          selectedDay={null}
        />
      </div>
      <div aria-hidden="true" className="mt-3 px-4">
        <div className={`h-12 rounded-control ${BLOCK}`} />
        <div className="mt-2 flex flex-col gap-2">
          <div
            className={`box-content h-31 rounded-card border border-transparent ${BLOCK}`}
          />
          <div
            className={`box-content h-31 rounded-card border border-transparent ${BLOCK}`}
          />
          <div
            className={`box-content h-31 rounded-card border border-transparent ${BLOCK}`}
          />
        </div>
      </div>
      <div className="sticky bottom-above-tabs mt-auto border-line border-t bg-canvas px-4 py-2">
        <div className="h-12" />
      </div>
    </>
  );
}
