import { Check } from "lucide-react";
import type { NutritionStandard } from "@/domain/settings";
import type { DayView } from "@/domain/week-plan-view";
import { DAY_STATUS_TEXT, dayStatusKindOf } from "./day-status";
import { formatDayShort, formatNutrition, formatStandard } from "./plan-format";

interface DaySummaryProps {
  day: DayView;
  today: string;
  standard: NutritionStandard;
}

/**
 * 고른 하루 요약 (docs/design.md 2.4). 합계와 판정은 be가 준 값 그대로다 (외식·스킵·치팅 칸은 0으로 센 합계).
 * 첫 줄: 날짜 / 하루 합계. 둘째 줄: 상태 문구 / 설정의 현재 기준 (판정 제외인 날은 기준을 보이지 않는다).
 */
export function DaySummary({ day, today, standard }: DaySummaryProps) {
  const kind = dayStatusKindOf(day.verdict);
  const isToday = day.date === today;

  return (
    <div className="px-4">
      <div className="flex h-6 items-center justify-between gap-2">
        <h3 className="text-heading tabular-nums">
          {formatDayShort(day.date)}
          {isToday && " · 오늘"}
        </h3>
        <p className="font-bold text-label tabular-nums">
          {formatNutrition(day.verdict.kcal, day.verdict.proteinG)}
        </p>
      </div>
      <div className="mt-1 flex min-h-5 flex-wrap items-center justify-between gap-x-2">
        <p
          className={`flex items-center gap-1 font-bold text-caption ${
            kind === "met"
              ? "text-ok"
              : kind === "excluded"
                ? "text-ink-muted"
                : "text-warn"
          }`}
        >
          {kind === "met" && <Check aria-hidden="true" className="size-3.5" />}
          {kind === "excluded" && <span aria-hidden="true">–</span>}
          {kind !== "met" && kind !== "excluded" && (
            <span aria-hidden="true">!</span>
          )}
          {DAY_STATUS_TEXT[kind]}
        </p>
        {kind !== "excluded" && (
          <p className="text-ink-muted text-micro tabular-nums">
            {formatStandard(standard.dailyKcal, standard.dailyProteinG)}
          </p>
        )}
      </div>
    </div>
  );
}
