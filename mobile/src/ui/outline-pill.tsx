import { StyleSheet, Text, View } from "react-native";
import { borderWidth, font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

/**
 * 알약 표시 (docs/design-v2.md 3.3 재고 확인, 4.1 비활성): caption1 ink, 테두리 1 lineStrong,
 * 안쪽 좌우 8·위아래 2, 모서리 반지름 = 높이의 절반.
 */
export function OutlinePill({ label }: { label: string }) {
  const colors = useColors();
  return (
    <View style={[styles.pill, { borderColor: colors.lineStrong }]}>
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.text, { color: colors.ink }]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderWidth: borderWidth.control,
    paddingHorizontal: space.xs,
    paddingVertical: space.xxxs,
    // radius.full: 지름의 절반. 높이가 글자에 따라 달라지므로 충분히 큰 값으로 둔다
    borderRadius: font.caption1.lineHeight,
  },
  text: { ...font.caption1 },
});
