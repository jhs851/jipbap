import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type HistoryBlankProps = {
  title: string;
  body: string;
  testID: string;
};

/** 대화 기록의 빈 화면 (design-v3 46.5 빈 기록·찾지 못함, v2 1.11 모양): 제목 title2 → 8 → 본문, 단추 없음 */
export function HistoryBlank({ title, body, testID }: HistoryBlankProps) {
  const colors = useColors();
  return (
    <View style={styles.container} testID={testID}>
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.title, { color: colors.ink }]}
      >
        {title}
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.body, { color: colors.inkMuted }]}
      >
        {body}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.xl,
    gap: space.xs,
  },
  title: { ...font.title2, textAlign: "center" },
  body: { ...font.body, textAlign: "center" },
});
