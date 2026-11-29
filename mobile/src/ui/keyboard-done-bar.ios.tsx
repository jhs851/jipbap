import { InputAccessoryView, Keyboard, StyleSheet, View } from "react-native";
import { space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { TextButton } from "./text-button";

/** 숫자 키패드 위의 완료 막대 id. 숫자 입력 칸이 `inputAccessoryViewID`로 이 막대를 붙인다 */
export const KEYBOARD_DONE_BAR_ID = "keyboard-done-bar";

/**
 * 숫자 키패드 위 완료 막대 (docs/design-v2.md 1.7): 숫자 키패드에는 닫는 키가 없어서 둔다. 누르면 키보드가 닫힌다.
 */
export function KeyboardDoneBar() {
  const colors = useColors();
  return (
    <InputAccessoryView nativeID={KEYBOARD_DONE_BAR_ID}>
      <View style={[styles.bar, { backgroundColor: colors.surfaceMuted }]}>
        <TextButton label="완료" onPress={() => Keyboard.dismiss()} />
      </View>
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  bar: { alignItems: "flex-end", paddingHorizontal: space.md },
});
