import { StyleSheet, Text, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol, type SfSymbolName } from "../ui/sf-symbol";

type ConsentHeadProps = {
  /** AI 동의·② `sparkles`, ① `heart.text.square` (design-v3 47.1) */
  icon: SfSymbolName;
  title: string;
  body: string;
};

/** 동의 시트의 머리 (33.2 1~3, 47.2·47.3-1 같은 부품): 아이콘 32 accent → 8 → 제목 → 8 → 설명 */
export function ConsentHead({ icon, title, body }: ConsentHeadProps) {
  const colors = useColors();
  return (
    <View style={styles.head}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <SfSymbol name={icon} size={size.iconState} color={colors.accent} />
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
    </View>
  );
}

const styles = StyleSheet.create({
  head: { gap: space.xs, paddingTop: space.md },
  title: { ...font.title2 },
  body: { ...font.body },
});
