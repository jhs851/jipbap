import { useRef } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
} from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { KEYBOARD_DONE_BAR_ID } from "./keyboard-done-bar";
import { SfSymbol } from "./sf-symbol";

type NumberInputRowProps = {
  label: string;
  /** VoiceOver 이름. 기본은 라벨 */
  accessibilityLabel?: string;
  value: string;
  onChangeText: (value: string) => void;
  /** 값 뒤의 단위 (`kcal`, `g`). 없으면 빈 자리 */
  unit: string | null;
  /** 소수점이 있는 키패드 (분량만) */
  decimal?: boolean;
  editable?: boolean;
  invalid?: boolean;
  testID?: string;
};

/**
 * 숫자 칸 (docs/design-v2.md 1.7): 왼쪽 라벨(body ink), 오른쪽 값(오른쪽 정렬) + 4 + 단위(inkMuted).
 * 칸 어디를 눌러도 입력이 시작된다. 숫자 키패드 위에 완료 막대가 붙는다.
 */
export function NumberInputRow({
  label,
  accessibilityLabel,
  value,
  onChangeText,
  unit,
  decimal = false,
  editable = true,
  invalid = false,
  testID,
}: NumberInputRowProps) {
  const colors = useColors();
  const input = useRef<TextInputInstance>(null);
  return (
    <Pressable
      accessible={false}
      onPress={() => input.current?.focus()}
      style={styles.row}
    >
      <Text style={[styles.label, { color: colors.ink }]}>{label}</Text>
      <TextInput
        ref={input}
        accessibilityLabel={accessibilityLabel ?? label}
        value={value}
        onChangeText={onChangeText}
        keyboardType={decimal ? "decimal-pad" : "number-pad"}
        inputAccessoryViewID={KEYBOARD_DONE_BAR_ID}
        editable={editable}
        testID={testID}
        style={[styles.input, { color: colors.ink }]}
      />
      {unit !== null && (
        <Text style={[styles.unit, { color: colors.inkMuted }]}>{unit}</Text>
      )}
      {invalid && (
        <SfSymbol
          name="exclamationmark.circle.fill"
          size={font.body.fontSize}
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
    gap: space.xxs,
    paddingHorizontal: space.md,
  },
  label: { ...font.body, marginRight: space.xs },
  input: {
    ...font.body,
    flex: 1,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
    paddingVertical: space.sm - space.xxs,
  },
  unit: { ...font.body },
});
