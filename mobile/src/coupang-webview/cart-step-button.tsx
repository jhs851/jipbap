import { StyleSheet, Text } from "react-native";
import { font, radius, size } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";

type CartStepButtonProps = {
  glyph: "−" | "+";
  accessibilityLabel: string;
  /** 0에서 −, 99에서 +: 글자 inkDisabled, 바탕 그대로 (design-v3 54.5) */
  disabled: boolean;
  onPress: () => void;
};

/** 담기 확인 품목 줄의 − · + 단추 (44 × 44, surfaceMuted, radius.control, title3) */
export function CartStepButton({
  glyph,
  accessibilityLabel,
  disabled,
  onPress,
}: CartStepButtonProps) {
  const colors = useColors();
  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, { backgroundColor: colors.surfaceMuted }]}
    >
      <Text
        style={[
          styles.glyph,
          { color: disabled ? colors.inkDisabled : colors.ink },
        ]}
      >
        {glyph}
      </Text>
    </FadePressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: size.hit,
    height: size.hit,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  glyph: { ...font.title3 },
});
