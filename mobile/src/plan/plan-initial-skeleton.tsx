import { StyleSheet, View } from "react-native";
import { radius, size, space } from "../theme/tokens";
import { SkeletonBlock } from "../ui/skeleton-block";

/** 2.2·2.10의 높이 가운데 1.15 토큰 목록에 없는 것 */
const HEIGHT = { statusLine: 32, statusText: 20, summary: 49, meals: 228 };
const STATUS_TEXT_WIDTH = 160;

/**
 * 앱이 막 떠서 서버의 오늘(보여줄 주)을 아직 모를 때의 뼈대.
 * 명세(2.10)의 로딩은 주가 정해진 뒤라 날짜 범위·요일 날짜를 바로 그리지만, 이때는 날짜를 모른다.
 * 그래서 주 이동 줄과 요일 줄도 뼈대로 둔다 (명세에 없는 상태라 보고에 적었다).
 */
export function PlanInitialSkeleton() {
  return (
    <View style={styles.container} testID="plan-initial-skeleton">
      <SkeletonBlock width="100%" height={size.weekNav} />
      <View style={styles.statusLine}>
        <SkeletonBlock width={STATUS_TEXT_WIDTH} height={HEIGHT.statusText} />
      </View>
      <View style={styles.dayRow}>
        <SkeletonBlock
          width="100%"
          height={size.dayCell}
          borderRadius={radius.control}
        />
      </View>
      <View style={styles.summary}>
        <SkeletonBlock width="100%" height={HEIGHT.summary} />
      </View>
      <View style={styles.meals}>
        <SkeletonBlock
          width="100%"
          height={HEIGHT.meals}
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
  statusLine: {
    height: HEIGHT.statusLine,
    alignItems: "center",
    justifyContent: "center",
  },
  dayRow: { marginTop: space.xs },
  summary: { marginTop: space.md },
  meals: { marginTop: space.sm },
});
