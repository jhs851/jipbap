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
import { SfSymbol, type SfSymbolName } from "./sf-symbol";

type PrimaryButtonProps = {
  label: string;
  onPress?: () => void;
  /** 누를 수 없음: 바탕 surfaceMuted, 글자 inkDisabled (1.7) */
  disabled?: boolean;
  /** 처리 중: 처리 중 표시 + 이 글자, 누를 수 없다 (1.7) */
  busy?: boolean;
  busyLabel?: string;
  /**
   * 누를 수 없는 모양이지만 누를 수 있다 (담기 확인의 **담기 시작**: 누르면 시작하지 않고 첫 잘못된 칸으로 간다, design-v3 54.5).
   * VoiceOver·스위치 제어가 닿고, 힌트로 까닭을 읽는다
   */
  lookDisabled?: { hint: string };
  /** 글자 뒤 아이콘 (앱 밖으로 여는 단추의 `arrow.up.right.square`, design-v3 54.8) */
  trailingIcon?: SfSymbolName;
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
  lookDisabled,
  trailingIcon,
  ref,
}: PrimaryButtonProps) {
  const colors = useColors();
  const inactive = disabled || busy;
  const dim = inactive || lookDisabled !== undefined;
  const text = busy ? (busyLabel ?? label) : label;
  return (
    <FadePressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityState={{ disabled: inactive, busy }}
      accessibilityHint={lookDisabled?.hint}
      disabled={inactive}
      onPress={onPress}
      style={[
        styles.button,
        { backgroundColor: dim ? colors.surfaceMuted : colors.accent },
      ]}
    >
      <View style={styles.row}>
        {busy && <ActivityIndicator size="small" color={colors.inkMuted} />}
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[
            styles.label,
            { color: dim ? colors.inkDisabled : colors.onAccent },
          ]}
        >
          {text}
        </Text>
        {trailingIcon !== undefined && (
          <SfSymbol
            name={trailingIcon}
            textStyle="headline"
            color={dim ? colors.inkDisabled : colors.onAccent}
          />
        )}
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
