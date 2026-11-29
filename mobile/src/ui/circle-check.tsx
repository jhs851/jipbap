import type { Ref } from "react";
import { type HostInstance, Pressable, StyleSheet } from "react-native";
import { borderWidth, size } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "./sf-symbol";

type CircleCheckProps = {
  /** VoiceOver 이름: `목살 집에 있음` */
  label: string;
  checked: boolean;
  disabled: boolean;
  onPress: () => void;
  ref?: Ref<HostInstance>;
};

/**
 * 동그라미 체크 (docs/design-v2.md 1.7): 지름 24, 테두리 1.5 lineStrong. 체크하면 바탕 accent에 checkmark 13 onAccent.
 * 누르는 영역 44. 누를 수 없을 때(과거 주): 안 됨은 테두리 inkDisabled·속 surfaceMuted, 됨은 바탕 inkDisabled·체크 surface.
 */
export function CircleCheck({
  label,
  checked,
  disabled,
  onPress,
  ref,
}: CircleCheckProps) {
  const colors = useColors();
  const slop = (size.hit - size.check) / 2;
  const fill = checked
    ? disabled
      ? colors.inkDisabled
      : colors.accent
    : disabled
      ? colors.surfaceMuted
      : "transparent";
  const border = checked
    ? fill
    : disabled
      ? colors.inkDisabled
      : colors.lineStrong;
  return (
    <Pressable
      ref={ref}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={slop}
      style={[styles.circle, { backgroundColor: fill, borderColor: border }]}
    >
      {checked && (
        <SfSymbol
          name="checkmark"
          size={size.iconSmall}
          color={disabled ? colors.surface : colors.onAccent}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: size.check,
    height: size.check,
    borderRadius: size.check / 2,
    borderWidth: borderWidth.ring,
    alignItems: "center",
    justifyContent: "center",
  },
});
