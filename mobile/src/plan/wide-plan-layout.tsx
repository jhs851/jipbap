import type { ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomAccessoryInset } from "../navigation/bottom-accessory-inset";
import { space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type WidePlanLayoutProps = {
  /** 고른 날. 바뀌면 하루 칸을 새로 그려 맨 위에서 시작한다 (2.12 "하루 칸은 맨 위로") */
  dayKey: string;
  weekSection: ReactNode;
  daySection: ReactNode;
  refreshing: boolean;
  onRefresh: () => void;
};

/**
 * 넓은 배치 (docs/design-v2.md 2.12, L2-2): 안전 영역 안 창을 같은 폭 두 칸으로 나눈다.
 * 왼쪽 주 칸, 오른쪽 하루 칸. 칸마다 좌우 16이라 칸 사이는 32이고 구분선은 없다. 두 칸은 따로 스크롤하고,
 * 어느 칸에서 당겨도 그 주 전체를 다시 읽는다. VoiceOver는 주 칸 → 하루 칸 순서로 읽는다.
 */
export function WidePlanLayout({
  dayKey,
  weekSection,
  daySection,
  refreshing,
  onRefresh,
}: WidePlanLayoutProps) {
  const colors = useColors();
  const accessoryInset = useBottomAccessoryInset();
  const insets = useSafeAreaInsets();
  return (
    <View
      testID="plan-screen"
      style={[
        styles.columns,
        {
          backgroundColor: colors.canvas,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <ScrollView
        testID="plan-week-column"
        style={styles.column}
        contentInsetAdjustmentBehavior="automatic"
        // 탭 바 위 대화 막대가 가리는 만큼 아래 여백을 더한다 (1.6, 16.1)
        contentInset={{ bottom: accessoryInset }}
        scrollIndicatorInsets={{ bottom: accessoryInset }}
        contentContainerStyle={styles.weekColumnContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {weekSection}
      </ScrollView>
      <ScrollView
        key={dayKey}
        testID="plan-day-column"
        style={styles.column}
        contentInsetAdjustmentBehavior="automatic"
        // 탭 바 위 대화 막대가 가리는 만큼 아래 여백을 더한다 (1.6, 16.1)
        contentInset={{ bottom: accessoryInset }}
        scrollIndicatorInsets={{ bottom: accessoryInset }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {daySection}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  columns: { flex: 1, flexDirection: "row" },
  column: { flex: 1 },
  weekColumnContent: { paddingBottom: space.lg },
});
