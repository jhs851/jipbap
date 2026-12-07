import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { IMPORTING, IMPORTING_READER } from "./health-app-messages";

/**
 * **가져오는 중** 칸 (design-v3 51.3): 시스템 처리 중 표시(작은 것) + 8 + 글자 `body` `inkMuted`. 누를 수 없다.
 * 큰 글자에서는 글자가 줄을 바꾼다 (51.7).
 */
export function HealthImportingRow() {
  const colors = useColors();
  return (
    <View
      accessible
      accessibilityLabel={IMPORTING_READER}
      accessibilityState={{ busy: true }}
      style={styles.row}
      testID="health-importing"
    >
      <ActivityIndicator size="small" color={colors.inkMuted} />
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.text, { color: colors.inkMuted }]}
      >
        {IMPORTING}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  text: { ...font.body, flexShrink: 1 },
});
