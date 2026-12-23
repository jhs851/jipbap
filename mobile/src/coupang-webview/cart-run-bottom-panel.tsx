import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { layout, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type CartRunBottomPanelProps = {
  children: ReactNode;
  /**
   * 안쪽 위아래: ① 단추 막대·② 확인 중·③ 진행·저장 1개의 양 입력은 12 (54.5·54.6·54.7·55.3, ③은 55.14-3에서 16 → 12),
   * 저장 화면 둘러보기의 한 줄 막대는 8 (55.14-3 안 A)
   */
  padding: "slim" | "bar";
  /**
   * 키보드가 판 바로 밑에 붙어 있다(저장 화면 한 줄 막대, 55.3) — 키보드가 홈 인디케이터를 덮으므로 아래 안전 영역을 비우지 않는다.
   * 담기 화면의 판은 키보드 뒤로 가므로(54.5) 주지 않는다.
   */
  aboveKeyboard?: boolean;
};

/**
 * 담는 화면의 아래 판 (design-v3 54.4): 바탕 surface, 위 구분선 line, 좌우 16, 아래 안전 영역 위.
 * 바탕은 창 폭 전체, 내용은 넓은 배치 한 칸 폭(54.4 "넓은 배치").
 */
export function CartRunBottomPanel({
  children,
  padding,
  aboveKeyboard = false,
}: CartRunBottomPanelProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const inset = INSET[padding];
  return (
    <View
      testID="cart-run-bottom-panel"
      style={[
        styles.panel,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          paddingTop: inset,
          paddingBottom: inset + (aboveKeyboard ? 0 : insets.bottom),
          paddingLeft: insets.left + space.md,
          paddingRight: insets.right + space.md,
        },
      ]}
    >
      <View
        style={[styles.column, { maxWidth: layout.readableMax * fontScale }]}
      >
        {children}
      </View>
    </View>
  );
}

const INSET = { slim: space.xs, bar: space.sm } as const;

// 내용이 창에 다 들어가지 않으면 웹뷰 자리(flex 1)가 먼저 줄고, 그래도 넘치면 판이 줄어 판 안 스크롤이 맡는다
// (키보드가 올라온 저장 1개의 양 입력 — 웹뷰가 0이 되어도 된다, 55.14-3)
const styles = StyleSheet.create({
  panel: { borderTopWidth: StyleSheet.hairlineWidth, flexShrink: 1 },
  column: { width: "100%", alignSelf: "center", flexShrink: 1 },
});
