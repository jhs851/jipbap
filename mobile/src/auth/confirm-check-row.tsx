import type { Ref } from "react";
import { type HostInstance, Pressable, StyleSheet, Text } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { CircleCheck } from "../ui/circle-check";
import { SfSymbol } from "../ui/sf-symbol";

type ConfirmCheckRowProps = {
  label: string;
  checked: boolean;
  disabled: boolean;
  invalid: boolean;
  onToggle: () => void;
  ref?: Ref<HostInstance>;
};

/**
 * 신청서의 확인 칸 (design-v3 31.5 "확인" 묶음): 왼쪽 동그라미 체크(지름 24) + 12 + 글자 (`body` `ink`). 칸 전체가 누르는 곳.
 * 오류면 오른쪽 끝에 exclamationmark.circle.fill (v2 1.7).
 */
export function ConfirmCheckRow({
  label,
  checked,
  disabled,
  invalid,
  onToggle,
  ref,
}: ConfirmCheckRowProps) {
  const colors = useColors();
  return (
    <Pressable
      accessible={false}
      disabled={disabled}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.row,
        pressed && { backgroundColor: colors.surfaceMuted },
      ]}
    >
      <CircleCheck
        ref={ref}
        label={label}
        checked={checked}
        disabled={disabled}
        onPress={onToggle}
      />
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.label, { color: colors.ink }]}
      >
        {label}
      </Text>
      {invalid && (
        <SfSymbol
          name="exclamationmark.circle.fill"
          textStyle="body"
          color={colors.danger}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  label: { ...font.body, flex: 1 },
});
