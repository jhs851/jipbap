import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

/** 레시피 보기에서 레시피가 없음 (design-v3 42.4 not_found): 제목 → 8 → 본문. 단추 없음 (뒤로 버튼으로 돌아간다) */
export function RecipeViewMissing() {
  const colors = useColors();
  return (
    <View style={styles.container} testID="recipe-view-missing">
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.title, { color: colors.ink }]}
      >
        레시피를 찾을 수 없습니다
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.body, { color: colors.inkMuted }]}
      >
        이미 지워진 레시피입니다.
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
