import { StyleSheet, TextInput, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { KeyboardDoneAccessory } from "./keyboard-done-accessory";
import { SfSymbol } from "./sf-symbol";

type TextInputRowProps = {
  /** VoiceOver 이름 (라벨이 보이지 않는 칸이라 이름으로만 준다) */
  accessibilityLabel: string;
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
  maxLength?: number;
  editable?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  /**
   * 줄 바꿈 키가 줄을 바꾸는 여러 줄 칸 (싫어하는 재료, 13.6): 최소 높이 3줄(88), 키보드 위 완료 막대.
   * 값은 이 칸의 완료 막대 id (화면 안에서 칸마다 달라야 한다)
   */
  lineBreaksDoneBarId?: string;
  /** 여러 줄 칸의 최소 줄 수. 기본 3 (싫어하는 재료 13.6), 만드는 법은 5 (22.2) */
  minLines?: number;
  testID?: string;
};

/**
 * 글자 입력 칸 (docs/design-v2.md 1.7): 라벨 없이 칸 전체가 입력, 안내 글자 inkMuted. 높이 최소 44.
 * 글자가 길면 칸이 높아지며 줄을 바꾼다 (1.5 "말줄임으로 자르지 않는다").
 * 오류가 있으면 오른쪽 끝에 exclamationmark.circle.fill 17 danger.
 */
export function TextInputRow({
  accessibilityLabel,
  placeholder,
  value,
  onChangeText,
  maxLength,
  editable = true,
  invalid = false,
  autoFocus = false,
  lineBreaksDoneBarId,
  minLines = 3,
  testID,
}: TextInputRowProps) {
  const colors = useColors();
  const lineBreaks = lineBreaksDoneBarId !== undefined;
  return (
    <View style={[styles.row, lineBreaks && styles.rowTop]}>
      <TextInput
        lineBreakStrategyIOS="hangul-word"
        accessibilityLabel={accessibilityLabel}
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        value={value}
        onChangeText={onChangeText}
        maxLength={maxLength}
        editable={editable}
        autoFocus={autoFocus}
        // 긴 글자는 말줄임 없이 줄을 바꾼다 (1.5). 줄 바꿈 키는 입력을 끝낸다 (여러 줄 칸이면 줄을 바꾼다)
        multiline
        submitBehavior={lineBreaks ? "newline" : "blurAndSubmit"}
        returnKeyType={lineBreaks ? "default" : "done"}
        inputAccessoryViewID={lineBreaksDoneBarId}
        scrollEnabled={false}
        testID={testID}
        style={[
          styles.input,
          lineBreaks && [
            styles.lines,
            { minHeight: font.body.lineHeight * minLines + LINES_PADDING * 2 },
          ],
          { color: colors.ink },
        ]}
      />
      {invalid && (
        <SfSymbol
          name="exclamationmark.circle.fill"
          textStyle="body"
          color={colors.danger}
        />
      )}
      {lineBreaksDoneBarId !== undefined && (
        <KeyboardDoneAccessory nativeID={lineBreaksDoneBarId} />
      )}
    </View>
  );
}

/** 여러 줄 칸의 위아래 안쪽 = (44 − 22) ÷ 2 = 11 */
const LINES_PADDING = (size.row - font.body.lineHeight) / 2;

const styles = StyleSheet.create({
  row: {
    minHeight: size.row,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  rowTop: { alignItems: "flex-start" },
  // 칸 전체가 입력: 줄 수 × 22 + 위아래 11씩 (3줄 88 13.6, 5줄 132 22.2)
  lines: { paddingVertical: LINES_PADDING, textAlignVertical: "top" },
  input: { ...font.body, flex: 1, paddingVertical: space.sm - space.xxs },
});
