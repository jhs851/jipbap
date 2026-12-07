import type { Ref } from "react";
import {
  ActivityIndicator,
  type HostInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { font, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { FadePressable } from "./fade-pressable";

type PrimaryButtonProps = {
  label: string;
  onPress?: () => void;
  /** 누를 수 없음: 바탕 surfaceMuted, 글자 inkDisabled (1.7) */
  disabled?: boolean;
  /** 처리 중: 처리 중 표시 + 이 글자, 누를 수 없다 (1.7) */
  busy?: boolean;
  busyLabel?: string;
  /** VoiceOver 포커스를 옮길 때 (기억해 둔 일정을 모두 지운 뒤의 새로 짜기, 17.3) */
  ref?: Ref<HostInstance>;
};

/** 주 버튼: 폭 전체, 높이 50, 바탕 accent, 글자 onAccent headline (docs/design-v2.md 1.7). */
export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  busy = false,
  busyLabel,
  ref,
}: PrimaryButtonProps) {
  const colors = useColors();
  const inactive = disabled || busy;
  const text = busy ? (busyLabel ?? label) : label;
  return (
    <FadePressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={[
        styles.button,
        { backgroundColor: inactive ? colors.surfaceMuted : colors.accent },
      ]}
    >
      <View style={styles.row}>
        {busy && <ActivityIndicator size="small" color={colors.inkMuted} />}
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.label,
            { color: inactive ? colors.inkDisabled : colors.onAccent },
          ]}
        >
          {text}
        </Text>
      </View>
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
  row: { flexDirection: "row", alignItems: "center", gap: space.xs },
  label: { ...font.headline, textAlign: "center" },
});
