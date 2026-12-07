import { StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { PrimaryButton } from "../ui/primary-button";
import { SfSymbol } from "../ui/sf-symbol";
import { STORAGE_BLANK } from "./body-consent-messages";

type StorageConsentBlankProps = {
  onAgree: () => void;
};

/**
 * 몸 정보 화면의 ① 없음 (design-v3 48.2 상태 표, ① 거둔 직후): 가운데 heart.text.square 32 inkMuted → 8 → 제목 title3 →
 * 8 → 본문 body inkMuted → 24 → 주 버튼 **몸 정보 넣기** (폭 전체) → ① 시트. 맨 위 완료 알림 줄과의 32는 화면이 둔다.
 */
export function StorageConsentBlank({ onAgree }: StorageConsentBlankProps) {
  const colors = useColors();
  return (
    <View style={styles.container} testID="body-storage-blank">
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <SfSymbol
          name="heart.text.square"
          size={size.iconState}
          color={colors.inkMuted}
        />
      </View>
      <Text
        lineBreakStrategyIOS="hangul-word"
        accessibilityRole="header"
        style={[styles.title, { color: colors.ink }]}
      >
        {STORAGE_BLANK.title}
      </Text>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.body, { color: colors.inkMuted }]}
      >
        {STORAGE_BLANK.body}
      </Text>
      <View style={styles.action}>
        <PrimaryButton label={STORAGE_BLANK.action} onPress={onAgree} />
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
  action: { alignSelf: "stretch", marginTop: space.lg - space.xs },
});
