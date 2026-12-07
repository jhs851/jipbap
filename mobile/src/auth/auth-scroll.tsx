import type { ReactNode, Ref } from "react";
import {
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { layout, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { useWideLayout } from "../ui/use-wide-layout";

type AuthScrollProps = {
  testID: string;
  children: ReactNode;
  /**
   * 내용이 화면보다 짧을 때 위아래 안전 영역 안의 높이를 채운다 (로그인 첫 화면: 단추 덩어리를 아래에 붙이려고, 31.3).
   * 스크롤 뷰가 안전 영역만큼 내용을 안쪽으로 밀므로(contentInsetAdjustmentBehavior) 창 높이가 아니라 안전 영역 안 높이다.
   * 창 높이로 채우면 안전 영역만큼 넘쳐 늘 스크롤되고 맨 아래 여백이 화면 밖으로 나간다.
   */
  fill?: boolean;
  /**
   * 내비게이션 막대가 없는 화면에서 스크롤 영역을 위 안전 영역 아래에서 시작한다. 상태 막대 자리는 `canvas` 고정 띠이고
   * 내용이 그 밑으로 지나가지 않는다. 띠 아래 구분선은 없다 (온보딩, design-v3 34.3)
   */
  topBand?: boolean;
  refreshControl?: React.ComponentProps<typeof ScrollView>["refreshControl"];
  scrollRef?: Ref<ScrollViewInstance>;
  /** 맨 위(y = −위 안전 영역)로 scrollTo할 화면만 켠다. 끄면 React Native가 y를 0에서 자른다 (ReadableScroll과 같은 까닭) */
  scrollToOverflowEnabled?: boolean;
};

/**
 * 로그인 묶음 화면의 바탕 스크롤 (design-v3 31.2·31.12). 탭 바·대화 막대가 없어 그 여백을 더하지 않는다.
 * 바탕 canvas, 좌우 안전 영역 안, 넓은 배치면 내용 폭 min(창 − 32, 672 × 글자 배율)로 가운데 (v2 1.16).
 * 키보드가 올라오면 입력 중인 칸이 가려지지 않게 아래 여백을 늘린다 (v2 1.17).
 */
export function AuthScroll({
  testID,
  children,
  fill = false,
  topBand = false,
  refreshControl,
  scrollRef,
  scrollToOverflowEnabled = false,
}: AuthScrollProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const wide = useWideLayout();
  const { width, height, fontScale } = useWindowDimensions();
  const containerWidth = Math.min(
    width - insets.left - insets.right,
    layout.readableMax * fontScale + space.md * 2,
  );
  const scroll = (
    <ScrollView
      ref={scrollRef}
      scrollToOverflowEnabled={scrollToOverflowEnabled}
      testID={testID}
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      style={{ backgroundColor: colors.canvas }}
      contentContainerStyle={[
        {
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
        fill && { minHeight: height - insets.top - insets.bottom },
      ]}
    >
      <View
        style={[
          fill && styles.fill,
          wide && [styles.centered, { width: containerWidth }],
        ]}
      >
        {children}
      </View>
    </ScrollView>
  );
  if (!topBand) return scroll;
  // 스크롤 뷰가 안전 영역과 겹치지 않으므로 iOS가 위 여백을 더하지 않는다 (아래 안전 영역·키보드 여백은 그대로)
  return (
    <View
      style={[
        styles.band,
        { paddingTop: insets.top, backgroundColor: colors.canvas },
      ]}
    >
      {scroll}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { flex: 1 },
  fill: { flexGrow: 1 },
  centered: { alignSelf: "center" },
});
