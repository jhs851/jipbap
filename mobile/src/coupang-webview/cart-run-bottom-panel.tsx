import type { ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { layout, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type CartRunBottomPanelProps = {
  children: ReactNode;
  /** 안쪽 위아래: ① 단추 막대·② 확인 중은 12, ③ 진행은 16 (54.5·54.6·54.7) */
  padding: "bar" | "panel";
};

/**
 * 담는 화면의 아래 판 (design-v3 54.4): 바탕 surface, 위 구분선 line, 좌우 16, 아래 안전 영역 위.
 * 바탕은 창 폭 전체, 내용은 넓은 배치 한 칸 폭(54.4 "넓은 배치").
 */
export function CartRunBottomPanel({
  children,
  padding,
}: CartRunBottomPanelProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const inset = padding === "bar" ? space.sm : space.md;
  return (
    <View
      style={[
        styles.panel,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          paddingTop: inset,
          paddingBottom: inset + insets.bottom,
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

const styles = StyleSheet.create({
  panel: { borderTopWidth: StyleSheet.hairlineWidth },
  column: { width: "100%", alignSelf: "center" },
});
