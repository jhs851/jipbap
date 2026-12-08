import { StyleSheet, Text, View } from "react-native";
import { font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { GUIDE } from "./settings-messages";

/**
 * "다음 생성부터 반영" 안내 상자 (docs/design-v2.md 5.1의 5번): 바탕 surfaceMuted, radius.control, 안쪽 12,
 * info.circle.fill + 4 + footnote inkMuted. 좌우 16, 앞 묶음에서 24. 고정 문구라 불러오는 동안에도 보인다 (5.5).
 */
export function SettingsGuide() {
  const colors = useColors();
  return (
    <View
      style={[styles.box, { backgroundColor: colors.surfaceMuted }]}
      accessible
      accessibilityLabel={GUIDE}
    >
      <SfSymbol
        name="info.circle.fill"
        textStyle="footnote"
        color={colors.inkMuted}
      />
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.text, { color: colors.inkMuted }]}
      >
        {GUIDE}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginTop: space.lg,
    marginHorizontal: space.md,
    padding: space.sm,
    borderRadius: radius.control,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xxs,
  },
  text: { ...font.footnote, flex: 1 },
});
