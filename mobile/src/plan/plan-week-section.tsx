import type { ReactNode } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import { addDays, weekStartOf } from "../../../domain/date.ts";
import type { WeekPlanView } from "../../../domain/week-plan-view.ts";
import { space } from "../theme/tokens";
import { NoticeLine } from "../ui/notice-line";
import { DayRow } from "./day-row";
import { DraftReview } from "./draft-review";
import { formatWeekLabel, formatWeekRange } from "./plan-format";
import { useRememberedMeals } from "./remembered-meals-requests";
import { useWeekPlan } from "./use-week-plan";
import { weekGuidesOf } from "./week-guide";
import { WeekNavRow } from "./week-nav-row";
import { WeekStatusLine } from "./week-status-line";

const PLAN_STATUS_TEXT = { draft: "초안", confirmed: "확정됨" } as const;

function statusTextOf(view: WeekPlanView): string {
  const status =
    view.plan === null ? "식단 없음" : PLAN_STATUS_TEXT[view.plan.status];
  const text = `${formatWeekLabel(view.weeksFromToday)} · ${status}`;
  return view.period === "past" ? `${text} · 보기 전용` : text;
}

type PlanWeekSectionProps = {
  weekStart: string;
  today: string;
  selectedDay: string;
  /** 불러오는 중이면 undefined */
  view: WeekPlanView | undefined;
  /** 알림 줄 자리 (없으면 자리를 차지하지 않는다) */
  notice: ReactNode;
  reviewExpanded: boolean;
  onToggleReview: () => void;
  onGoToWeek: (weekStart: string) => void;
  onPickDay: (date: string, from: "day-row" | "review") => void;
  /** 좁은 배치: 요일 줄의 위치(이 덩어리 위 끝에서 잰 y)를 알린다. 훑어보기 줄을 누르면 그 자리로 스크롤한다 */
  onDayRowLayout?: (y: number) => void;
};

/**
 * 식단 화면의 위 덩어리 (docs/design-v2.md 2.1의 2~6): 주 이동 줄, 주 상태 줄, 알림 줄 자리, 초안 훑어보기, 요일 줄.
 * 좁은 배치에서는 화면 위쪽, 넓은 배치(2.12)에서는 왼쪽 주 칸이다.
 * 간격 (2.2, 2.4): 위 8 → 주 이동 44 → 주 상태 32 → (알림 줄) → 8 → (훑어보기 → 24) → 요일 줄.
 * 알림 줄 자리 맨 위에는 그 주에 붙은 주 안내(2.3)가 먼저 오고, 그 아래 4에 동작 결과 알림이 온다.
 */
export function PlanWeekSection({
  weekStart,
  today,
  selectedDay,
  view,
  notice,
  reviewExpanded,
  onToggleReview,
  onGoToWeek,
  onPickDay,
  onDayRowLayout,
}: PlanWeekSectionProps) {
  const thisWeek = weekStartOf(today);
  const showReview = view?.plan?.status === "draft" && view.period !== "past";
  // 표시하지 못한 기억 일정은 초안인 주에서만 읽는다 (17.5). 식단을 다시 읽으면 함께 다시 읽는다
  const planReadAt = useWeekPlan(weekStart).dataUpdatedAt;
  const remembered = useRememberedMeals(
    weekStart,
    planReadAt,
    view?.plan?.status === "draft" && view.period !== "past",
  ).data;
  const guides = weekGuidesOf(view, remembered);

  return (
    <View style={styles.section}>
      <WeekNavRow
        rangeLabel={formatWeekRange(weekStart, today)}
        onPrevious={() => onGoToWeek(addDays(weekStart, -7))}
        onNext={() => onGoToWeek(addDays(weekStart, 7))}
      />
      <WeekStatusLine
        text={view === undefined ? null : statusTextOf(view)}
        past={view?.period === "past"}
        onGoToThisWeek={
          weekStart === thisWeek ? null : () => onGoToWeek(thisWeek)
        }
      />
      {guides.map((guide) => (
        <View
          key={guide}
          style={[styles.notice, guide !== guides[0] && styles.stacked]}
        >
          <NoticeLine kind="notice" text={guide} />
        </View>
      ))}
      {notice !== null && (
        <View style={[styles.notice, guides.length > 0 && styles.stacked]}>
          {notice}
        </View>
      )}
      {showReview && view.plan !== null && (
        <View style={styles.review}>
          <DraftReview
            days={view.plan.days}
            expanded={reviewExpanded}
            onToggle={onToggleReview}
            onPickDay={(date) => onPickDay(date, "review")}
          />
        </View>
      )}
      <View
        style={!showReview && styles.dayRowGap}
        onLayout={(event: LayoutChangeEvent) =>
          onDayRowLayout?.(event.nativeEvent.layout.y)
        }
      >
        <DayRow
          weekStart={weekStart}
          today={today}
          selectedDay={selectedDay}
          days={view === undefined ? "loading" : (view.plan?.days ?? null)}
          onPickDay={(date) => onPickDay(date, "day-row")}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: space.xs },
  notice: { paddingHorizontal: space.md },
  /** 주 안내 아래 줄과의 사이 (2.3) */
  stacked: { marginTop: space.xxs },
  review: { paddingTop: space.xs, paddingBottom: space.lg },
  dayRowGap: { marginTop: space.xs },
});
