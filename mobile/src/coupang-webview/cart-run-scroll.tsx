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

type CartRunScrollProps = {
  children: ReactNode;
  /** 내용 아래 끝 여백 (① 확인 24, ④ 결과는 아래 안전 영역 위 24) */
  bottom: number;
  scrollRef?: Ref<ScrollViewInstance>;
  testID?: string;
};

/**
 * 담는 화면 ①·④의 내용 스크롤 (design-v3 54.5·54.8): 바탕 canvas, 좌우 16, 머리 아래 16부터.
 * 넓은 배치에서는 한 칸 폭(672 × 글자 배율) 가운데(54.4). 키보드가 올라오면 고른 칸이 보이게 아래 여백을 늘린다(1.17).
 */
export function CartRunScroll({
  children,
  bottom,
  scrollRef,
  testID,
}: CartRunScrollProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  return (
    <ScrollView
      ref={scrollRef}
      testID={testID}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      style={[styles.scroll, { backgroundColor: colors.canvas }]}
      contentContainerStyle={{
        paddingTop: space.md,
        paddingBottom: bottom,
        paddingLeft: insets.left + space.md,
        paddingRight: insets.right + space.md,
      }}
    >
      <View
        style={[styles.column, { maxWidth: layout.readableMax * fontScale }]}
      >
        {children}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  column: { width: "100%", alignSelf: "center" },
});
