import { StyleSheet, Text } from "react-native";
import { font, fontWeight, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "./fade-pressable";

/** 보이는 높이 32 (design-v3 41.2, v2 1.7 작은 단추). 누르는 영역은 위아래로 넓혀 44 */
const VISIBLE_HEIGHT = 32;

type SmallButtonProps = {
  label: string;
  accessibilityLabel: string;
  accessibilityHint?: string;
  onPress: () => void;
  disabled?: boolean;
};

/**
 * 작은 단추 (v2 1.7, design-v3 41.2): 보이는 높이 32, 누르는 영역 44, 안쪽 좌우 12, 바탕 surfaceMuted,
 * 글자 subheadline 600 accent, 모서리 radius.full. 레시피 폼 ml 줄의 +1큰술·+1작은술.
 */
export function SmallButton({
  label,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  disabled = false,
}: SmallButtonProps) {
  const colors = useColors();
  const slop = (size.hit - VISIBLE_HEIGHT) / 2;
  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={{ top: slop, bottom: slop }}
      style={[styles.button, { backgroundColor: colors.surfaceMuted }]}
    >
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[
          styles.text,
          { color: disabled ? colors.inkDisabled : colors.accent },
        ]}
      >
        {label}
      </Text>
    </FadePressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: VISIBLE_HEIGHT,
    justifyContent: "center",
    paddingHorizontal: space.sm,
    // radius.full: 큰 글자로 높아져도 끝이 둥글게 (지름의 절반 이상)
    borderRadius: VISIBLE_HEIGHT,
  },
  text: { ...font.subheadline, fontWeight: fontWeight.semibold },
});
