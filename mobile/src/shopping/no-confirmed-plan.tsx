import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { PrimaryButton } from "../ui/primary-button";

/**
 * 확정된 식단이 없는 주 (docs/design-v2.md 3.7). "식단 화면으로 가기"를 누르면 식단 탭으로 바뀌고 같은 주가 보인다
 * (보던 주는 두 탭이 함께 쓴다).
 */
export function NoConfirmedPlan({ past }: { past: boolean }) {
  const colors = useColors();
  return (
    <View style={styles.container} testID="no-confirmed-plan">
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.title, { color: colors.ink }]}
      >
        이 주에는 확정한 식단이 없습니다
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.body, { color: colors.inkMuted }]}
      >
        {past
          ? "지난 주라 식단을 새로 짜거나 확정할 수 없습니다."
          : "식단을 짜고 확정하면 장보기 목록이 만들어집니다."}
      </Text>
      <View style={styles.button}>
        <PrimaryButton
          label="식단 화면으로 가기"
          onPress={() => router.navigate("/")}
        />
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
