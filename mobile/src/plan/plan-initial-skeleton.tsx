import { StyleSheet, useWindowDimensions, View } from "react-native";
import { WEEKDAYS } from "../../../domain/settings.ts";
import { font, radius, size, skeleton, space } from "../theme/tokens";
import { SkeletonBlock } from "../ui/skeleton-block";
import {
  daySummarySkeletonHeight,
  MEAL_GROUP_SKELETON_HEIGHT,
} from "./plan-skeleton-sizes";

/**
 * 앱이 막 떠서 서버의 오늘(보여줄 주)을 아직 모를 때의 뼈대 (docs/design-v2.md 2.10 "로딩: 처음 열 때").
 * 어느 주인지 모르므로 주 이동 줄의 날짜 범위와 요일 칸도 뼈대다. 양 끝 ‹ › 단추는 보이지 않는다.
 */
export function PlanInitialSkeleton() {
  const { fontScale } = useWindowDimensions();
  return (
    <View style={styles.container} testID="plan-initial-skeleton">
      <View style={styles.weekNav}>
        <SkeletonBlock
          width={skeleton.lineWidth}
          height={font.headline.lineHeight * fontScale}
        />
      </View>
      <View style={styles.statusLine}>
        <SkeletonBlock
          width={skeleton.lineWidth}
          height={font.subheadline.lineHeight * fontScale}
        />
      </View>
      <View style={styles.dayRow}>
        {WEEKDAYS.map((weekday) => (
          <View key={weekday} style={styles.dayCell}>
            <SkeletonBlock
              width="100%"
              height={size.dayCell}
              borderRadius={radius.control}
            />
          </View>
        ))}
      </View>
      <View style={styles.summary}>
        <SkeletonBlock
          width="100%"
          height={daySummarySkeletonHeight(fontScale)}
        />
      </View>
      <View style={styles.meals}>
        <SkeletonBlock
          width="100%"
          height={MEAL_GROUP_SKELETON_HEIGHT}
          borderRadius={radius.group}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: space.xs,
    paddingHorizontal: space.md,
    paddingBottom: space.lg,
  },
  weekNav: {
    minHeight: size.weekNav,
    alignItems: "center",
    justifyContent: "center",
  },
  statusLine: {
    minHeight: size.weekStatus,
    alignItems: "center",
    justifyContent: "center",
  },
  dayRow: { marginTop: space.xs, flexDirection: "row", gap: space.xxs },
  dayCell: { flex: 1 },
  summary: { marginTop: space.md },
  meals: { marginTop: space.sm },
});
