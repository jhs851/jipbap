import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";

/**
 * 조용한 알림 (docs/design-v2.md 16.5 "함께 빠짐"의 알림: inkMuted, info.circle.fill).
 * 1.11 알림 줄과 같은 배치(아이콘 + 4 + footnote)이고 색만 inkMuted다.
 */
export function AssistantMutedNotice({ text }: { text: string }) {
  const colors = useColors();
  return (
    <View style={styles.row} accessible accessibilityLabel={text}>
      <SfSymbol
        name="info.circle.fill"
        textStyle="footnote"
        color={colors.inkMuted}
      />
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.text, { color: colors.inkMuted }]}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: space.xxs },
  text: { ...font.footnote, flex: 1 },
});
