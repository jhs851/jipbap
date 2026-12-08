import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";

/** 과거 주 꼬리말 (docs/design-v2.md 2.6): 끼니 묶음 아래 8, 자물쇠 + 4 + 문구. */
export function PastWeekFooter() {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <SfSymbol name="lock.fill" textStyle="footnote" color={colors.inkMuted} />
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.text, { color: colors.inkMuted }]}
      >
        지난 주는 보기 전용입니다. 메뉴를 바꿀 수 없습니다.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xxs,
    paddingHorizontal: space.md,
    marginTop: space.xs,
  },
  text: { ...font.footnote, flex: 1 },
});
