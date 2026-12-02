import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "./sf-symbol";

type PushRowProps = {
  label: string;
  /** 오른쪽 값 (`body` `inkMuted`). 빈 글자면 값 없이 화살표만 */
  value: string;
  /** 숫자 값이면 고정폭 숫자 (32.1 **신청 {n}**) */
  tabularValue?: boolean;
  accessibilityLabel: string;
  onPress: () => void;
  testID?: string;
};

/**
 * 밀어 들어가는 묶음 칸 (설정 "계정" 묶음, design-v3 34.1·32.1): 왼쪽 라벨 `body` `ink`, 오른쪽 값 + 4 + `chevron.right` 13 `inkMuted`.
 * 글자 배율 1.5 이상이면 값과 화살표를 라벨 아래 줄 왼쪽에 둔다 (v2 1.5 쌓기. 라벨이 낱말 중간에서 끊기지 않게).
 */
export function PushRow({
  label,
  value,
  tabularValue = false,
  accessibilityLabel,
  onPress,
  testID,
}: PushRowProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        stacked && styles.stacked,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <Text
        style={[
          styles.label,
          !stacked && styles.labelBeside,
          { color: colors.ink },
        ]}
      >
        {label}
      </Text>
      <View style={styles.trailing}>
        {value !== "" && (
          <Text
            style={[
              styles.value,
              !stacked && styles.valueBeside,
              tabularValue && styles.tabular,
              { color: colors.inkMuted },
            ]}
          >
            {value}
          </Text>
        )}
        <SfSymbol
          name="chevron.right"
          size={size.iconSmall}
          color={colors.inkMuted}
        />
      </View>
    </Pressable>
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
  stacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    justifyContent: "center",
    gap: space.xxs,
  },
  label: { ...font.body },
  labelBeside: { flex: 1 },
  trailing: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xxs,
  },
  value: { ...font.body, flexShrink: 1 },
  valueBeside: { textAlign: "right" },
  tabular: { fontVariant: ["tabular-nums"] },
});
