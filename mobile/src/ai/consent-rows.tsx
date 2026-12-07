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
};

export function ConsentRows({ rows }: ConsentRowsProps) {
  const colors = useColors();
  const groupColors = useSheetGroupColors();
  return (
    <View style={[styles.group, { backgroundColor: groupColors.group }]}>
      {rows.map((row, index) => (
        <View key={row.label}>
          {index > 0 && (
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
  row: {
    gap: space.xxs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: space.md },
  label: { ...font.footnote },
  value: { ...font.body },
});
