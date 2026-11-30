import { type ReactNode, useRef } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  useWindowDimensions,
} from "react-native";
import { font, fontScale, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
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
  /** 빈 칸의 값 자리 안내 글자 (inkMuted). 탄수화물·지방의 `값 없음` (13.4) */
  placeholder?: string;
  /** 라벨 뒤 8에 붙는 표시 (탄수화물·지방의 추정 알약, 13.4) */
  labelAccessory?: ReactNode;
  editable?: boolean;
  invalid?: boolean;
  testID?: string;
};

/**
 * 숫자 칸 (docs/design-v2.md 1.7): 왼쪽 라벨(body ink), 오른쪽 값(오른쪽 정렬) + 4 + 단위(inkMuted).
 * 칸 어디를 눌러도 입력이 시작된다. 숫자 키패드 위에 완료 막대가 붙는다 (누르면 키보드가 닫힌다).
 * 글자 배율 1.5 이상이면 값이 라벨 아래 줄로 와서 왼쪽에서 시작한다 (1.5 쌓기 규칙, 4.4·5.1).
 */
export function NumberInputRow({
  label,
  accessibilityLabel,
  value,
  onChangeText,
  unit,
  decimal = false,
  placeholder,
  labelAccessory,
  editable = true,
  invalid = false,
  testID,
}: NumberInputRowProps) {
  const colors = useColors();
  const input = useRef<TextInputInstance>(null);
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  return (
    <Pressable
      accessible={false}
      onPress={() => input.current?.focus()}
      style={[styles.row, stacked && styles.rowStacked]}
    >
      <Text
        style={[
          styles.label,
          stacked && styles.labelStacked,
          { color: colors.ink },
        ]}
      >
        {label}
      </Text>
      {labelAccessory}
      <TextInput
        ref={input}
        accessibilityLabel={accessibilityLabel ?? label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        keyboardType={decimal ? "decimal-pad" : "number-pad"}
        // 숫자 키패드에는 닫는 키가 없어 키보드 위에 완료 막대를 둔다 (1.7). iOS가 칸마다 그리는 기본 막대(UIToolbar)다.
        // 공용 InputAccessoryView 하나를 nativeID로 여러 칸에 붙이는 방식은 Fabric에서 처음 찾은 칸 하나에만 붙어 쓰지 않는다.
        returnKeyType="done"
        inputAccessoryViewButtonLabel="완료"
        editable={editable}
        testID={testID}
        style={[
          styles.input,
          stacked && styles.inputStacked,
          { color: colors.ink },
        ]}
      />
      {unit !== null && (
        <Text style={[styles.unit, { color: colors.inkMuted }]}>{unit}</Text>
      )}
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
    gap: space.xxs,
    paddingHorizontal: space.md,
  },
  rowStacked: { flexWrap: "wrap", paddingTop: space.xs },
  label: { ...font.body, marginRight: space.xs },
  labelStacked: { width: "100%", marginRight: 0 },
  input: {
    ...font.body,
    flex: 1,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
    paddingVertical: space.sm - space.xxs,
  },
  inputStacked: { textAlign: "left" },
  unit: { ...font.body },
});
