import { useRef } from "react";
import {
  type HostInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import type { MealRating } from "../../../domain/meal-rating.ts";
import type { Slot } from "../../../domain/recipe.ts";
import { REMEMBER_WEEKS_AHEAD } from "../../../domain/remembered-meal.ts";
import type { WeekPlanView } from "../../../domain/week-plan-view.ts";
import { radius, space } from "../theme/tokens";
import { SkeletonBlock } from "../ui/skeleton-block";
import { DaySummary } from "./day-summary";
import { EmptyWeek } from "./empty-week";
import { MealGroup } from "./meal-group";
import type { MealSaving } from "./meal-row";
import { OtherWeeksRemembered } from "./other-weeks-remembered";
import { PastWeekFooter } from "./past-week-footer";
import type { Notice } from "./plan-notices-context";
import {
  daySummarySkeletonHeight,
  MEAL_GROUP_SKELETON_HEIGHT,
} from "./plan-skeleton-sizes";
import { RememberedMealsGroup } from "./remembered-meals-group";

type PlanDaySectionProps = {
  /** 불러오는 중이면 undefined */
  view: WeekPlanView | undefined;
  selectedDay: string;
  today: string;
  /** 위 간격: 좁은 배치는 요일 줄 아래 16, 넓은 배치의 하루 칸은 위 8 (2.2, 2.12) */
  topGap: number;
  /** 저장이 진행 중 (2.7 한 번에 하나) */
  busy: boolean;
  /** 새로 짜기 진행 중 (빈 화면의 버튼이 처리 중 표시) */
  regenerating: boolean;
  onRegenerate: () => void;
  noticeOf: (date: string, slot: Slot) => Notice | null;
  onSwap: (date: string, slot: Slot) => void;
  onMarkOut: (date: string, slot: Slot, kind: "eat_out" | "skip") => void;
  onReleaseOut: (date: string, slot: Slot, kind: "eat_out" | "skip") => void;
  onLeftover: (date: string, slot: Slot) => void;
  onRate: (date: string, slot: Slot, rating: MealRating | null) => void;
  savingOf: (date: string, slot: Slot) => MealSaving | null;
};

/**
 * 식단 화면의 아래 덩어리 (docs/design-v2.md 2.1의 7~9): 고른 하루 요약, 끼니 묶음, (과거 주) 꼬리말.
 * 식단 없는 주는 그 자리에 빈 화면(2.10). 좁은 배치에서는 요일 줄 아래, 넓은 배치(2.12)에서는 오른쪽 하루 칸이다.
 */
export function PlanDaySection({
  view,
  selectedDay,
  today,
  topGap,
  busy,
  regenerating,
  onRegenerate,
  noticeOf,
  onSwap,
  onMarkOut,
  onReleaseOut,
  onLeftover,
  onRate,
  savingOf,
}: PlanDaySectionProps) {
  const { fontScale } = useWindowDimensions();
  const regenerateRef = useRef<HostInstance | null>(null);
  if (view === undefined) {
    return (
      <View style={[styles.section, { paddingTop: topGap }]}>
        <View style={styles.inset}>
          <SkeletonBlock
            width="100%"
            height={daySummarySkeletonHeight(fontScale)}
          />
        </View>
        <View style={[styles.inset, styles.meals]}>
          <SkeletonBlock
            width="100%"
            height={MEAL_GROUP_SKELETON_HEIGHT}
            borderRadius={radius.group}
          />
        </View>
      </View>
    );
  }

  if (view.plan === null) {
    return (
      <EmptyWeek
        past={view.period === "past"}
        disabled={busy}
        regenerating={regenerating}
        onRegenerate={onRegenerate}
        regenerateRef={regenerateRef}
        remembered={
          view.period === "past" ? undefined : (
            <>
              {/* 기억은 식단 없는 다음 주부터 4주 뒤의 주까지 생긴다 (17.1, 22.5 B-7) */}
              {view.weeksFromToday >= 1 &&
                view.weeksFromToday <= REMEMBER_WEEKS_AHEAD && (
                  <RememberedMealsGroup
                    weekStart={view.weekStart}
                    busy={busy}
                    regenerateRef={regenerateRef}
                  />
                )}
              <View style={styles.otherWeeksInEmpty}>
                <OtherWeeksRemembered
                  weekStart={view.weekStart}
                  today={today}
                />
              </View>
            </>
          )
        }
      />
    );
  }

  const day = view.plan.days.find(
    (candidate) => candidate.date === selectedDay,
  );
  if (day === undefined) return null;
  const past = view.period === "past";

  return (
    <View style={[styles.section, { paddingTop: topGap }]}>
      <DaySummary
        day={day}
        isToday={day.date === today}
        standard={view.standard}
        carbFatStandard={view.carbFatStandard}
      />
      <View style={styles.meals}>
        <MealGroup
          meals={day.meals}
          readOnly={past}
          busy={busy}
          noticeOf={(slot) => noticeOf(day.date, slot)}
          onSwap={(slot) => onSwap(day.date, slot)}
          onMarkOut={(slot, kind) => onMarkOut(day.date, slot, kind)}
          onReleaseOut={(slot, kind) => onReleaseOut(day.date, slot, kind)}
          onLeftover={(slot) => onLeftover(day.date, slot)}
          onRate={(slot, rating) => onRate(day.date, slot, rating)}
          savingOf={(slot) => savingOf(day.date, slot)}
        />
      </View>
      {past && <PastWeekFooter />}
      {/* 이번 주와 모든 미래 주(식단이 있어도)에서 다른 주의 기억을 알린다. 과거 주에는 없다.
          자리는 과거 주 꼬리말과 같은 곳, 끼니 묶음 아래 24 (22.5, 22.5-1 4번) */}
      {!past && (
        <View style={styles.otherWeeks}>
          <OtherWeeksRemembered weekStart={view.weekStart} today={today} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingBottom: space.lg },
  inset: { paddingHorizontal: space.md },
  meals: { marginTop: space.sm },
  otherWeeks: { marginTop: space.lg, paddingHorizontal: space.md },
  // 빈 화면 안(좌우 16): 기억 묶음 꼬리말 아래 8, 묶음이 없으면 빈 화면 아래 (22.5)
  // 묶음 꼬리말과 같은 시작점(화면 좌우 32)에 맞춘다
  otherWeeksInEmpty: { alignSelf: "stretch", paddingHorizontal: space.md },
});
