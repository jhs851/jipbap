import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { PrimaryButton } from "../ui/primary-button";

/** 레시피가 0개 (docs/design-v2.md 4.2). */
export function RecipeListEmpty({ onAdd }: { onAdd: () => void }) {
  const colors = useColors();
  return (
    <View style={styles.container} testID="recipe-list-empty">
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.title, { color: colors.ink }]}
      >
        레시피가 없습니다
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.body, { color: colors.inkMuted }]}
      >
        레시피를 추가해야 식단을 짤 수 있습니다.
      </Text>
      <View style={styles.button}>
        <PrimaryButton label="레시피 추가" onPress={onAdd} />
      </View>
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
  button: { alignSelf: "stretch", marginTop: space.lg - space.xs },
});
