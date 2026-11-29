import { StyleSheet, View } from "react-native";
import type { WeekPlanView } from "../../../domain/week-plan-view.ts";
import { radius, space } from "../theme/tokens";
import { SkeletonBlock } from "../ui/skeleton-block";
import { DaySummary } from "./day-summary";
import { EmptyWeek } from "./empty-week";
import { MealGroup } from "./meal-group";
import { PastWeekFooter } from "./past-week-footer";

/** 로딩 뼈대의 높이 (2.10: 요약 49, 끼니 묶음 228). 1.15 토큰 목록에는 없는 값이다. */
const SKELETON = { summary: 49, meals: 228 } as const;

type PlanDaySectionProps = {
  /** 불러오는 중이면 undefined */
  view: WeekPlanView | undefined;
  selectedDay: string;
  today: string;
  /** 위 간격: 좁은 배치는 요일 줄 아래 16, 넓은 배치의 하루 칸은 위 8 (2.2, 2.12) */
  topGap: number;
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
}: PlanDaySectionProps) {
  if (view === undefined) {
    return (
      <View style={[styles.section, { paddingTop: topGap }]}>
        <View style={styles.inset}>
          <SkeletonBlock width="100%" height={SKELETON.summary} />
        </View>
        <View style={[styles.inset, styles.meals]}>
          <SkeletonBlock
            width="100%"
            height={SKELETON.meals}
            borderRadius={radius.group}
          />
        </View>
      </View>
    );
  }

  if (view.plan === null) {
    return <EmptyWeek past={view.period === "past"} />;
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
      />
      <View style={styles.meals}>
        <MealGroup meals={day.meals} readOnly={past} />
      </View>
      {past && <PastWeekFooter />}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingBottom: space.lg },
  inset: { paddingHorizontal: space.md },
  meals: { marginTop: space.sm },
});
