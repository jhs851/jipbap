import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";

type AiLockStatusRowProps = { unlocked: boolean };

/**
 * AI 잠금 묶음의 상태 칸 (docs/design-v2.md 14.3): 왼쪽 자물쇠(글자 크기 inkMuted) + 8 + **상태**, 오른쪽 값.
 * 잠김은 `lock.fill` + **잠김**(inkMuted), 풀림은 `lock.open.fill` + **풀림**(ink). 아이콘 모양과 글자로 구분한다.
 * 누를 수 없다. 글자 배율 1.5 이상이면 값이 아래 줄로 온다 (5.1).
 */
export function AiLockStatusRow({ unlocked }: AiLockStatusRowProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const value = unlocked ? "풀림" : "잠김";
  return (
    <View
      accessible
      accessibilityLabel={`상태, ${value}`}
      testID="ai-lock-status"
      style={[styles.row, stacked && styles.stacked]}
    >
      <View style={styles.label}>
        <SfSymbol
          name={unlocked ? "lock.open.fill" : "lock.fill"}
          textStyle="body"
          color={colors.inkMuted}
        />
        <Text style={[styles.text, { color: colors.ink }]}>상태</Text>
      </View>
      <Text
        style={[
          styles.text,
          { color: unlocked ? colors.ink : colors.inkMuted },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: space.xxs,
  },
  label: { flexDirection: "row", alignItems: "center", gap: space.xs },
  text: { ...font.body },
});
