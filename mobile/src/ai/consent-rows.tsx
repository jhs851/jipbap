import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { useSheetGroupColors } from "../ui/sheet-group-colors";

/**
 * 동의 시트의 묶음 (33.2 4, 47.2 4·47.3-1 4 같은 부품). AI 동의는 칸 넷(보내는 것, 받는 곳, 언제, 집밥에 남는 것). 칸마다 위 라벨(footnote inkMuted) → 4 → 내용(body ink), 안쪽 위아래 12.
 * 바탕은 시트 안 상자 규칙 (33.2-1): 시트 바탕(surface)과 구분되게 밝은 화면 canvas, 어두운 화면 surfaceMuted.
 */
type ConsentRowsProps = {
  rows: readonly { label: string; value: string }[];
  /** 칸들 앞의 첫 칸 (6-1 기록 스위치 칸, 33.2). 칸 사이 구분선은 같다 */
  first?: ReactNode;
  /** 머리말 바로 아래 묶음이면 위 간격 8 (6-1 "머리말 → 8 → 묶음"). 기본은 설명 아래 24 */
  belowHeader?: boolean;
};

export function ConsentRows({
  rows,
  first,
  belowHeader = false,
}: ConsentRowsProps) {
  const colors = useColors();
  const groupColors = useSheetGroupColors();
  return (
    <View
      style={[
        styles.group,
        belowHeader && styles.belowHeader,
        { backgroundColor: groupColors.group },
      ]}
    >
      {first}
      {rows.map((row, index) => (
        <View key={row.label}>
          {(index > 0 || first !== undefined) && (
            <View
              style={[styles.separator, { backgroundColor: colors.line }]}
            />
          )}
          <View
            accessible
            accessibilityLabel={`${row.label}, ${row.value}`}
            style={styles.row}
          >
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.label, { color: colors.inkMuted }]}
            >
              {row.label}
            </Text>
            <Text
              lineBreakStrategyIOS="hangul-word"
              style={[styles.value, { color: colors.ink }]}
            >
              {row.value}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    borderRadius: radius.group,
    marginTop: space.lg,
    overflow: "hidden",
  },
  belowHeader: { marginTop: space.xs },
  row: {
    gap: space.xxs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
  label: { ...font.footnote },
  value: { ...font.body },
});
