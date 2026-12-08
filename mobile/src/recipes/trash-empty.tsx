import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

/** 빈 휴지통 (design-v3 36.4 상태 표): 제목 + 본문, 단추 없음 (뒤로 버튼으로 돌아간다). */
export function TrashEmpty() {
  const colors = useColors();
  return (
    <View style={styles.container} testID="trash-empty">
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.title, { color: colors.ink }]}
      >
        휴지통이 비어 있습니다
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.body, { color: colors.inkMuted }]}
      >
        삭제한 레시피가 여기에 모입니다.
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
