import { type RefObject, useId, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  useWindowDimensions,
  View,
} from "react-native";
import {
  borderWidth,
  font,
  fontScale,
  radius,
  size,
  space,
} from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { KeyboardDoneAccessory } from "../ui/keyboard-done-accessory";
import { COUPANG_SAVE_TEXT } from "./coupang-save-text";

type CoupangSaveAmountRowProps = {
  value: string;
  unit: string;
  /** VoiceOver 힌트 (도움말 글, 55.8) */
  help: string;
  error: string | null;
  editable: boolean;
  onChangeText: (value: string) => void;
  inputRef: RefObject<TextInputInstance | null>;
};

/**
 * "1개에 든 양" 입력 줄 (design-v3 55.5 3번): 바탕 canvas, 모서리 12, 안쪽 위아래 8·좌우 12, 최소 높이 44.
 * 왼쪽 라벨 · 오른쪽 숫자 칸(폭 120, 오른쪽 정렬, 폭이 같은 숫자) + 4 + 단위. 잘못되면 테두리 1 danger, 초점이면 2 accent.
 * 소수 키패드 + 완료 막대. 배율 1.5 이상이면 라벨 위, 숫자 칸 + 단위 아래(라벨 아래 4, 55.8).
 */
export function CoupangSaveAmountRow({
  value,
  unit,
  help,
  error,
  editable,
  onChangeText,
  inputRef,
}: CoupangSaveAmountRowProps) {
  const colors = useColors();
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  const [focused, setFocused] = useState(false);
  const doneBarId = `save-amount-done-${useId()}`;
  return (
    <Pressable
      accessible={false}
      onPress={() => inputRef.current?.focus()}
      style={[
        styles.row,
        stacked && styles.rowStacked,
        {
          backgroundColor: colors.canvas,
          borderColor: focused ? colors.accent : colors.danger,
          borderWidth: focused
            ? borderWidth.focus
            : error !== null
              ? borderWidth.control
              : 0,
        },
      ]}
    >
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[
          styles.label,
          !stacked && styles.labelFill,
          { color: colors.ink },
        ]}
      >
        {COUPANG_SAVE_TEXT.amountLabel}
      </Text>
      <View style={[styles.value, stacked && styles.valueStacked]}>
        <TextInput
          ref={inputRef}
          testID="coupang-save-amount"
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          editable={editable}
          autoFocus
          keyboardType="decimal-pad"
          inputAccessoryViewID={doneBarId}
          accessibilityLabel={`${COUPANG_SAVE_TEXT.amountLabel}, ${unit}`}
          accessibilityHint={error === null ? help : `${error}, ${help}`}
          style={[
            styles.input,
            stacked && styles.inputStacked,
            { color: colors.ink },
          ]}
        />
        <Text style={[styles.unit, { color: colors.inkMuted }]}>{unit}</Text>
      </View>
      <KeyboardDoneAccessory nativeID={doneBarId} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: size.hit,
    borderRadius: radius.control,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  rowStacked: {
    flexDirection: "column",
    alignItems: "flex-start",
    gap: space.xxs,
  },
  label: { ...font.body },
  labelFill: { flex: 1 },
  value: { flexDirection: "row", alignItems: "center", gap: space.xxs },
  valueStacked: { alignSelf: "stretch" },
  input: {
    ...font.body,
    width: size.amountField,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
    padding: 0,
  },
  inputStacked: { textAlign: "left" },
  unit: { ...font.body },
});
