import { StyleSheet, Text, View } from "react-native";
import { borderWidth, font, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";
import { SfSymbol } from "../ui/sf-symbol";

type CoupangButtonProps = {
  itemName: string;
  opened: boolean;
  onPress: () => void;
};

/**
 * 쿠팡 버튼 (docs/design-v2.md 3.4): 폭 전체, 높이 50.
 * 열어 보지 않음: 보조 버튼 "쿠팡에서 찾기" + 바깥 링크 아이콘 / 열어봄: 조용한 테두리 버튼 "✓ 열어봄 · 쿠팡에서 다시 찾기".
 */
export function CoupangButton({
  itemName,
  opened,
  onPress,
}: CoupangButtonProps) {
  const colors = useColors();
  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel={
        opened
          ? `${itemName} 열어봄, 쿠팡에서 다시 찾기`
          : `${itemName} 쿠팡에서 찾기`
      }
      accessibilityHint="쿠팡 앱이나 Safari에서 열립니다"
      onPress={onPress}
      style={[
        styles.button,
        opened
          ? { borderWidth: borderWidth.control, borderColor: colors.line }
          : { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <View style={styles.row}>
        {opened && (
          <SfSymbol
            name="checkmark"
            size={font.headline.fontSize}
            color={colors.inkMuted}
          />
        )}
        <Text
          style={[
            styles.label,
            { color: opened ? colors.inkMuted : colors.accent },
          ]}
        >
          {opened ? "열어봄 · 쿠팡에서 다시 찾기" : "쿠팡에서 찾기"}
        </Text>
        {!opened && (
          <SfSymbol
            name="arrow.up.right.square"
            size={font.headline.fontSize}
            color={colors.accent}
          />
        )}
      </View>
    </FadePressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: size.buttonLarge,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  row: { flexDirection: "row", alignItems: "center", gap: space.xxs },
  label: { ...font.headline, textAlign: "center" },
});
