import type { ReactNode, Ref } from "react";
import {
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomAccessoryInset } from "../navigation/bottom-accessory-inset";
import { layout, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { useWideLayout } from "./use-wide-layout";

type ReadableScrollProps = {
  testID: string;
  children: ReactNode;
  /** 당겨서 다시 불러오기. 없으면 당길 수 없다 */
  onRefresh?: () => void;
  refreshing?: boolean;
  /** 화면이 직접 스크롤할 때 (설정의 맨 위 오류 칸으로, 5.3) */
  scrollRef?: Ref<ScrollViewInstance>;
  /**
   * 머리 막대 밑 맨 위(y = −막대 높이)로 scrollTo할 화면만 켠다. React Native는 scrollTo의 y를
   * contentInset(우리는 0)으로 자르는데 iOS가 더한 막대 여백은 모르므로, 끄면 y가 0에서 멈춰 맨 위 묶음이 막대 밑에 남는다.
   */
  scrollToOverflowEnabled?: boolean;
  /**
   * 그리기와 같은 프레임에 스크롤 자리를 옮길 때 (레시피 폼의 계산 뒤 화면 자리, 04-recipes 15.3).
   * 값이 바뀔 때만 UIScrollView의 contentOffset에 넣는다. 처음부터 주지 않으면 지금처럼 맨 위에서 시작한다
   */
  contentOffset?: { x: number; y: number };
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
  scrollRef,
  scrollToOverflowEnabled = false,
  contentOffset,
}: ReadableScrollProps) {
  const colors = useColors();
  const accessoryInset = useBottomAccessoryInset();
  const insets = useSafeAreaInsets();
  const wide = useWideLayout();
  const { width, fontScale } = useWindowDimensions();
  const containerWidth = Math.min(
    width - insets.left - insets.right,
    layout.readableMax * fontScale + space.md * 2,
  );

  return (
    <ScrollView
      ref={scrollRef}
      scrollToOverflowEnabled={scrollToOverflowEnabled}
      contentOffset={contentOffset}
      testID={testID}
      contentInsetAdjustmentBehavior="automatic"
      // 탭 바 위 대화 막대가 가리는 만큼 아래 여백을 더한다 (1.6, 16.1)
      contentInset={{ bottom: accessoryInset }}
      scrollIndicatorInsets={{ bottom: accessoryInset }}
      // 키보드가 올라오면 그만큼 아래 여백을 늘려 고르고 있는 입력 칸이 가려지지 않게 스크롤된다 (설정)
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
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
