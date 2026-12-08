import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { PrimaryButton } from "../ui/primary-button";

/** 없는 레시피 (docs/design-v2.md 4.6): 제목 → 24 → 레시피 목록으로. */
export function RecipeNotFound() {
  const colors = useColors();
  return (
    <View style={styles.container} testID="recipe-not-found">
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.title, { color: colors.ink }]}
      >
        레시피를 찾을 수 없습니다
      </Text>
      <View style={styles.button}>
        <PrimaryButton label="레시피 목록으로" onPress={() => router.back()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.xl,
  },
  title: { ...font.title2, textAlign: "center" },
  button: { alignSelf: "stretch", marginTop: space.lg },
});
