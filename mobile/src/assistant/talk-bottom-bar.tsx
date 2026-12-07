import type { ReactNode } from "react";
import {
  type LayoutChangeEvent,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { layout, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";

type TalkBottomBarProps = {
  /** ① 알림 자리 (알릴 것이 있을 때만, 없으면 자리도 없다) */
  notice: ReactNode;
  /** ② 입력칸, 또는 끝난 대화의 끝남 판 */
  children: ReactNode;
  /** ③ 적용 부분 (마지막 응답에 할 일 줄이 있고 키보드가 내려가 있을 때만) */
  applyPart: ReactNode;
  /** 키보드가 이 막대의 아래 끝을 가리는 높이 (use-keyboard-overlap). 0이 아니면 키보드 위에 붙는다 */
  keyboard: { visible: boolean; overlap: number };
  onLayout: (event: LayoutChangeEvent) => void;
};

/**
 * 대화 모양의 아래 막대 (design-v3 45.4): 시트 아래(안전 영역 위)에 붙고, 키보드가 올라오면 키보드 위에 붙는다.
 * 바탕 surface(불투명), 위 구분선 line, 좌우 16·위 8. 위에서 ① → 8 → ② → 8 → ③, 아래는 8 + 아래 안전 영역(키보드가 있으면 8만).
 * 넓은 배치에서 안 내용 폭은 layout.readableMax × 글자 배율 이하, 가운데 (45.2).
 */
export function TalkBottomBar({
  notice,
  children,
  applyPart,
  keyboard,
  onLayout,
}: TalkBottomBarProps) {
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  return (
    // 아래 안전 영역은 이 막대 자리의 실제 값으로 둔다 (useSafeAreaInsets는 시트 밖의 값이다, assistant-sheet.tsx)
    <SafeAreaView
      edges={keyboard.visible ? [] : ["bottom"]}
      onLayout={onLayout}
      testID="talk-bottom-bar"
      style={[
        styles.bar,
        { backgroundColor: colors.surface, borderTopColor: colors.line },
      ]}
    >
      <View
        style={[
          styles.column,
          {
            maxWidth: layout.readableMax * fontScale,
            paddingBottom: space.xs + keyboard.overlap,
          },
        ]}
      >
        {notice}
        {children}
        {applyPart}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: space.md,
    paddingTop: space.xs,
  },
  column: { width: "100%", alignSelf: "center", gap: space.xs },
});
