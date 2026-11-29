import { StyleSheet, TextInput, View } from "react-native";
import { font, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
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
  testID,
}: TextInputRowProps) {
  const colors = useColors();
  return (
    <View style={styles.row}>
      <TextInput
        accessibilityLabel={accessibilityLabel}
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        value={value}
        onChangeText={onChangeText}
        maxLength={maxLength}
        editable={editable}
        autoFocus={autoFocus}
        // 긴 글자는 말줄임 없이 줄을 바꾼다 (1.5). 줄 바꿈 키는 입력을 끝낸다
        multiline
        submitBehavior="blurAndSubmit"
        returnKeyType="done"
        scrollEnabled={false}
        testID={testID}
        style={[styles.input, { color: colors.ink }]}
      />
      {invalid && (
        <SfSymbol
          name="exclamationmark.circle.fill"
          size={font.body.fontSize}
          color={colors.danger}
        />
      )}
    </View>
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
  input: { ...font.body, flex: 1, paddingVertical: space.sm - space.xxs },
});
