import { StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { PrimaryButton } from "../ui/primary-button";
import { SecondaryButton } from "../ui/secondary-button";
import { SfSymbol, type SfSymbolName } from "../ui/sf-symbol";

type Action = { label: string; onPress: () => void };

type RecommendationBlankProps = {
  title: string;
  body: string;
  primary: Action;
  secondary?: Action;
  /** 머리 그림 (기본 info.circle. 몸무게 기록 빈 화면은 scalemass, design-v3 49.2) */
  icon?: SfSymbolName;
  testID?: string;
};

/**
 * 추천을 낼 수 없을 때 (design-v3 48.4 B)와 몸무게 기록이 없을 때 (49.2 빈 기록): v2 1.11 오류 화면과 같은 배치·간격. `info.circle` 32 `inkMuted` → 8 → 제목 `title3`
 * → 8 → 본문 `body` `inkMuted` → 24 → 주 버튼 (→ 8 → 보조 버튼). 의학 조언 문구는 두지 않는다.
 */
export function RecommendationBlank({
  title,
  body,
  primary,
  secondary,
  icon = "info.circle",
  testID = "recommendation-blank",
}: RecommendationBlankProps) {
  const colors = useColors();
  return (
    <View style={styles.container} testID={testID}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <SfSymbol name={icon} size={size.iconState} color={colors.inkMuted} />
      </View>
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
      <View style={styles.actions}>
        <PrimaryButton label={primary.label} onPress={primary.onPress} />
        {secondary !== undefined && (
          <SecondaryButton
            label={secondary.label}
            onPress={secondary.onPress}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingTop: space.xl,
  },
  title: { ...font.title3, textAlign: "center" },
  body: { ...font.body, textAlign: "center" },
  actions: {
    alignSelf: "stretch",
    gap: space.xs,
    marginTop: space.lg - space.xs,
  },
});
