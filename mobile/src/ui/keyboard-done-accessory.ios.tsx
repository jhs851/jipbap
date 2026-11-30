import { InputAccessoryView, Keyboard, StyleSheet, View } from "react-native";
import { space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { TextButton } from "./text-button";

/**
 * 여러 줄 글자 칸의 키보드 위 완료 막대 (docs/design-v2.md 13.6: 줄 바꿈 키는 줄을 바꾸므로 키보드를 닫을 단추가 따로 있어야 한다).
 * 숫자 칸은 iOS가 칸마다 그리는 기본 막대를 쓰지만(number-input-row), 그 막대는 숫자 키패드에만 나온다.
 * InputAccessoryView는 nativeID로 처음 찾은 칸 하나에만 붙으므로(Fabric), 칸마다 다른 nativeID를 준다.
 */
export function KeyboardDoneAccessory({ nativeID }: { nativeID: string }) {
  const colors = useColors();
  return (
    // 막대 바탕은 InputAccessoryView 자체 색으로 칠한다: 안의 내용은 RN이 안전 영역 안에 두어,
    // 내용에만 색을 주면 Duo 옆 레일 폭(오른쪽 84)만큼 비어 보인다. 막대는 레일보다 위에 그려진다 (심바 실기기)
    <InputAccessoryView
      nativeID={nativeID}
      backgroundColor={colors.surfaceMuted}
    >
      <View style={styles.bar}>
        <TextButton label="완료" onPress={() => Keyboard.dismiss()} />
      </View>
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  bar: { alignItems: "flex-end", paddingHorizontal: space.md },
});
