import type { ReactNode } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomAccessoryInset } from "../navigation/bottom-accessory-inset";
import { layout, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { useWideLayout } from "../ui/use-wide-layout";

type PlanFallbackScrollProps = {
  children: ReactNode;
  /** 당겨서 다시 불러오기. 없으면 당길 수 없다 */
  onRefresh?: () => void;
  refreshing?: boolean;
};

/**
 * 보일 식단이 없을 때(처음 뼈대, 오류 화면)의 화면 바탕: 한 칸 스크롤.
 * 넓은 배치에서는 한 칸 배치의 내용 폭(1.16: min(창 폭 − 32, 672 × 글자 배율))으로 가운데 둔다 (2.12 오류 상태).
 */
export function PlanFallbackScroll({
  children,
  onRefresh,
  refreshing = false,
}: PlanFallbackScrollProps) {
  const colors = useColors();
  const accessoryInset = useBottomAccessoryInset();
  const insets = useSafeAreaInsets();
  const wide = useWideLayout();
  const { width, fontScale } = useWindowDimensions();
  // 안의 부품이 좌우 16을 스스로 두므로 그 16씩을 더한 폭이다. 안쪽 내용 폭은 min(창 폭 − 32, 672 × 글자 배율).
  const containerWidth = Math.min(
    width - insets.left - insets.right,
    layout.readableMax * fontScale + space.md * 2,
  );

  return (
    <ScrollView
      testID="plan-screen"
      contentInsetAdjustmentBehavior="automatic"
      // 탭 바 위 대화 막대가 가리는 만큼 아래 여백을 더한다 (1.6, 16.1)
      contentInset={{ bottom: accessoryInset }}
      scrollIndicatorInsets={{ bottom: accessoryInset }}
      style={{ backgroundColor: colors.canvas }}
      contentContainerStyle={{
        paddingLeft: insets.left,
        paddingRight: insets.right,
      }}
      refreshControl={
        onRefresh === undefined ? undefined : (
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        )
      }
    >
      <View style={wide ? [styles.centered, { width: containerWidth }] : null}>
        {children}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { alignSelf: "center" },
});
