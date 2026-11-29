import type { ReactNode } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { layout, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { useWideLayout } from "./use-wide-layout";

type ReadableScrollProps = {
  testID: string;
  children: ReactNode;
  /** 당겨서 다시 불러오기. 없으면 당길 수 없다 */
  onRefresh?: () => void;
  refreshing?: boolean;
};

/**
 * 한 칸 화면의 바탕 스크롤 (docs/design-v2.md 1.16 "넓은 배치의 한 칸", 3.9·4.8·5.6).
 * 좁은 배치는 그대로, 넓은 배치는 내용 폭 min(창 폭 − 32, 672 × 글자 배율)로 가운데 둔다. 바탕 canvas는 창 전체.
 * 안의 부품이 좌우 16을 스스로 두므로 감싸는 폭은 그 16씩을 더한 값이다.
 */
export function ReadableScroll({
  testID,
  children,
  onRefresh,
  refreshing = false,
}: ReadableScrollProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const wide = useWideLayout();
  const { width, fontScale } = useWindowDimensions();
  const containerWidth = Math.min(
    width - insets.left - insets.right,
    layout.readableMax * fontScale + space.md * 2,
  );

  return (
    <ScrollView
      testID={testID}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.canvas }}
      contentContainerStyle={{
        paddingLeft: insets.left,
        paddingRight: insets.right,
        paddingBottom: space.lg,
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
