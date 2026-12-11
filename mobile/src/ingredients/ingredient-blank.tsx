import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type IngredientBlankProps = { title: string; body: string; testID: string };

/**
 * 재료 관리의 빈 화면 (design-v3 58.2 재료 0개, 58.3-5 재료가 없음): 위아래 32·좌우 16, 가운데,
 * 제목(title2) → 8 → 본문(body inkMuted). 단추 없음.
 */
export function IngredientBlank({ title, body, testID }: IngredientBlankProps) {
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
