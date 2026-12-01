import { StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";
import { CONSENT_BODY, CONSENT_TITLE } from "./ai-messages";

/** 동의 시트의 머리 (33.2 1~3): sparkles 32 accent → 8 → 제목 → 8 → 설명 */
export function ConsentHead() {
  const colors = useColors();
  return (
    <View style={styles.head}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <SfSymbol name="sparkles" size={size.iconState} color={colors.accent} />
      </View>
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: colors.ink }]}
      >
        {CONSENT_TITLE}
      </Text>
      <Text style={[styles.body, { color: colors.inkMuted }]}>
        {CONSENT_BODY}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.xs, paddingTop: space.md },
  title: { ...font.title2 },
  body: { ...font.body },
});
