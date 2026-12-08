import { StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";

type ApplyGuideWarningProps = {
  text: string;
  /** 고르지 않은 줄 안내는 앞에 info.circle.fill (16.7) */
  icon?: boolean;
};

/** 적용 막대의 안내 한 줄 중 warn 색 (docs/design-v2.md 16.7·16.8): footnote, 가운데 정렬. */
export function ApplyGuideWarning({
  text,
  icon = false,
}: ApplyGuideWarningProps) {
  const colors = useColors();
  return (
    <View style={styles.row} accessible accessibilityLabel={text}>
      {icon && (
        <SfSymbol
          name="info.circle.fill"
          textStyle="footnote"
          color={colors.warn}
        />
      )}
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.text, { color: colors.warn }]}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "flex-start",
    gap: space.xxs,
  },
  text: { ...font.footnote, textAlign: "center", flexShrink: 1 },
});
