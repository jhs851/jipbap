import { StyleSheet, Text } from "react-native";
import { font, fontWeight, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "../ui/fade-pressable";

type CoupangSaveBarButtonProps = {
  label: string;
  /** 작은 주 버튼(바탕 accent) · 작은 보조 버튼(바탕 surfaceMuted) */
  tone: "primary" | "secondary";
  /** 글자 배율 1.5 이상에서 막대를 쌓으면 폭 전체 (55.14-3) */
  wide: boolean;
  onPress: () => void;
};

/**
 * 저장 막대의 작은 단추 (design-v3 55.14-3): 높이 44, 안쪽 좌우 16, radius.control, 글자 subheadline 600.
 * 주는 accent 바탕에 onAccent, 보조는 surfaceMuted 바탕에 accent. 막대에는 누를 수 없는 단추를 두지 않는다.
 */
export function CoupangSaveBarButton({
  label,
  tone,
  wide,
  onPress,
}: CoupangSaveBarButtonProps) {
  const colors = useColors();
  const primary = tone === "primary";
  return (
    <FadePressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.button,
        wide && styles.wide,
        { backgroundColor: primary ? colors.accent : colors.surfaceMuted },
      ]}
    >
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[
          styles.label,
          { color: primary ? colors.onAccent : colors.accent },
        ]}
      >
        {label}
      </Text>
    </FadePressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: size.hit,
    paddingHorizontal: space.md,
    borderRadius: radius.control,
    alignItems: "center",
    justifyContent: "center",
  },
  wide: { alignSelf: "stretch" },
  label: {
    ...font.subheadline,
    fontWeight: fontWeight.semibold,
    textAlign: "center",
  },
});
