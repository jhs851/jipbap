import { StyleSheet, Text, useColorScheme, View } from "react-native";
import { font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { CONSENT_ROWS } from "./ai-messages";

/**
 * 동의 시트의 묶음 (33.2 4): 칸 셋(보내는 것, 받는 곳, 언제). 칸마다 위 라벨(footnote inkMuted) → 4 → 내용(body ink), 안쪽 위아래 12.
 * 바탕은 시트 안 상자 규칙 (33.2-1): 시트 바탕(surface)과 구분되게 밝은 화면 canvas, 어두운 화면 surfaceMuted.
 */
export function ConsentRows() {
  const colors = useColors();
  const dark = useColorScheme() === "dark";
  return (
    <View
      style={[
        styles.group,
        { backgroundColor: dark ? colors.surfaceMuted : colors.canvas },
      ]}
    >
      {CONSENT_ROWS.map((row, index) => (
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
            <Text style={[styles.label, { color: colors.inkMuted }]}>
              {row.label}
            </Text>
            <Text style={[styles.value, { color: colors.ink }]}>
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
