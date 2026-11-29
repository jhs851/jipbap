import { StyleSheet, Text } from "react-native";
import { font, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "./fade-pressable";

type PrimaryButtonProps = {
  label: string;
  onPress?: () => void;
};

/** 주 버튼: 폭 전체, 높이 50, 바탕 accent, 글자 onAccent headline (docs/design-v2.md 1.7). */
export function PrimaryButton({ label, onPress }: PrimaryButtonProps) {
  const colors = useColors();
  return (
    <FadePressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.button, { backgroundColor: colors.accent }]}
    >
      <Text style={[styles.label, { color: colors.onAccent }]}>{label}</Text>
    </FadePressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: "stretch",
    minHeight: size.buttonLarge,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.md,
  },
  label: { ...font.headline, textAlign: "center" },
});
