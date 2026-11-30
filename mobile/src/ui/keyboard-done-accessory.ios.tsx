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
    // InputAccessoryView는 키보드 위로 옮겨 그리는 내용 말고도 칸 자리(절대 위치, 폭 전체)에 자기 뷰를 하나 남긴다.
    // 위의 backgroundColor는 그 뷰에도 칠해지고, 화면을 다시 열어 네이티브 뷰가 재사용되면 그 뷰가 숨김에서 풀려
    // 숫자 칸 위에 회색 띠로 덮였다 (심바 실기기, 레시피 수정 폼을 다시 열 때). 칸 자리의 뷰는 투명하게(누름도 받지 않게) 둔다.
    // 키보드 위 막대는 별도 뷰라 이 투명도와 상관없이 칠해진다
    <InputAccessoryView
      nativeID={nativeID}
      backgroundColor={colors.surfaceMuted}
      style={styles.inPlace}
    >
      <View style={styles.bar}>
        <TextButton label="완료" onPress={() => Keyboard.dismiss()} />
      </View>
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  inPlace: { opacity: 0 },
  bar: { alignItems: "flex-end", paddingHorizontal: space.md },
});
