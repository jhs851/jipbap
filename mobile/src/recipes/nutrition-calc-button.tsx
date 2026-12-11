import type { Ref } from "react";
import {
  ActivityIndicator,
  type HostInstance,
  Pressable,
  StyleSheet,
  Text,
} from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";

type NutritionCalcButtonProps = {
  enabled: boolean;
  calculating: boolean;
  onPress: () => void;
  /** 계산 뒤 화면 자리의 기준 칸이자 되돌리기 뒤 VoiceOver 포커스 자리 (15.3) */
  ref?: Ref<HostInstance>;
};

/**
 * 영양 묶음의 "재료로 계산" 칸 (docs/design-v2.md 15.1의 5, 15.2): `sum` + 8 + 글자(body accent), 칸 전체가 단추.
 * 재료를 고르기 전에는 inkDisabled, 계산하는 동안 처리 중 표시 + "계산하는 중…".
 */
export function NutritionCalcButton({
  enabled,
  calculating,
  onPress,
  ref,
}: NutritionCalcButtonProps) {
  const colors = useColors();
  const disabled = !enabled || calculating;
  const tint = enabled ? colors.accent : colors.inkDisabled;
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={calculating ? "계산하는 중…" : "재료로 계산"}
      accessibilityState={{ disabled, busy: calculating }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      {calculating ? (
        <ActivityIndicator size="small" color={colors.inkMuted} />
      ) : (
        <SfSymbol name="sum" textStyle="body" color={tint} />
      )}
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.text, { color: calculating ? colors.inkMuted : tint }]}
      >
        {calculating ? "계산하는 중…" : "재료로 계산"}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  text: { ...font.body },
});
