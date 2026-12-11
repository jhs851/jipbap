import { type ReactNode, type RefObject, useId, useRef } from "react";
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
import { KeyboardDoneAccessory } from "./keyboard-done-accessory";
import { SfSymbol } from "./sf-symbol";

type NumberInputRowProps = {
  label: string;
  /** VoiceOver 이름. 기본은 라벨 */
  accessibilityLabel?: string;
  value: string;
  onChangeText: (value: string) => void;
  /** 칸에서 나올 때 (레시피 폼의 목표 범위 검사, 22.4) */
  onBlur?: () => void;
  /** 칸을 누르는 순간, 커서가 가기 전 (레시피 폼 분량 칸의 숟가락 기다림 버리기, design-v3 58.7-5 4번) */
  onPressIn?: () => void;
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
  /** 부르는 쪽이 칸에 커서를 둘 때 (추천 화면의 **기준 직접 넣기** 뒤 칼로리 칸, design-v3 48.1) */
  inputRef?: RefObject<TextInputInstance | null>;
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
  onBlur,
  onPressIn,
  unit,
  decimal = false,
  placeholder,
  labelAccessory,
  editable = true,
  invalid = false,
  testID,
  inputRef,
}: NumberInputRowProps) {
  const colors = useColors();
  const ownInput = useRef<TextInputInstance>(null);
  const input = inputRef ?? ownInput;
  // 칸마다 다른 완료 막대 id (InputAccessoryView는 nativeID로 처음 찾은 칸 하나에만 붙는다)
  const doneBarId = `number-done-${useId()}`;
  const stacked = useWindowDimensions().fontScale >= fontScale.stackAt;
  return (
    <Pressable
      accessible={false}
      onPressIn={onPressIn}
      onPress={() => input.current?.focus()}
      style={[styles.row, stacked && styles.rowStacked]}
    >
      <Text
        lineBreakStrategyIOS="hangul-word"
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
        onBlur={onBlur}
        onPressIn={onPressIn}
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        keyboardType={decimal ? "decimal-pad" : "number-pad"}
        // 숫자 키패드에는 닫는 키가 없어 키보드 위에 폭 전체 완료 막대를 둔다 (1.7).
        // iOS 기본 막대(returnKeyType + inputAccessoryViewButtonLabel의 UIToolbar)는 iOS 26에서 오른쪽에 떠 있는 유리 단추로
        // 그려져(심바 실기기) 쓰지 않는다. 칸마다 다른 id의 InputAccessoryView를 붙인다
        inputAccessoryViewID={doneBarId}
        editable={editable}
        testID={testID}
        style={[
          styles.input,
          stacked && styles.inputStacked,
          { color: colors.ink },
        ]}
      />
      {unit !== null && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.unit, { color: colors.inkMuted }]}
        >
          {unit}
        </Text>
      )}
      <KeyboardDoneAccessory nativeID={doneBarId} />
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
