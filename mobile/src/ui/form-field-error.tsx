import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  type HostInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "./sf-symbol";

type FormFieldErrorProps = {
  message: string;
  /**
   * 저장이 거절될 때마다 바뀌는 값. 주면 그때마다 VoiceOver 포커스가 이 줄로 온다 (맨 위 오류 칸에만 준다. 4.5, 5.3)
   */
  focusToken?: number;
  /**
   * 주면 focusToken이 바뀔 때 바로 포커스를 옮기지 않고 부르는 쪽에 넘긴다. 부르는 쪽이 키보드를 내리고 이 줄로 스크롤한 뒤
   * `focus()`를 부른다 (온보딩 입력 거절, design-v3 34.3)
   */
  onFocusRequest?: (request: FieldErrorFocusRequest) => void;
};

export type FieldErrorFocusRequest = {
  /** 이 오류 줄 (스크롤할 자리를 재는 데 쓴다) */
  view: HostInstance;
  /** VoiceOver 포커스를 이 줄로 옮긴다 */
  focus: () => void;
};

/**
 * 입력 칸 바로 아래의 오류 줄 (docs/design-v2.md 1.7 "입력이 잘못됐을 때"): 같은 묶음 안 한 줄,
 * 앞에 exclamationmark.circle.fill 13 + 4 + footnote danger. 좌우 16, 위아래 8.
 */
export function FormFieldError({
  message,
  focusToken,
  onFocusRequest,
}: FormFieldErrorProps) {
  const colors = useColors();
  const ref = useRef<HostInstance>(null);

  // focusToken이 바뀔 때만 (부르는 쪽 함수가 바뀌어도 다시 옮기지 않는다)
  const request = useRef(onFocusRequest);
  request.current = onFocusRequest;
  useEffect(() => {
    const view = ref.current;
    if (focusToken === undefined || view === null) return;
    const focus = () => AccessibilityInfo.sendAccessibilityEvent(view, "focus");
    if (request.current === undefined) focus();
    else request.current({ view, focus });
  }, [focusToken]);

  return (
    <View ref={ref} style={styles.row} accessible accessibilityLabel={message}>
      <SfSymbol
        name="exclamationmark.circle.fill"
        textStyle="footnote"
        color={colors.danger}
      />
      <Text
        lineBreakStrategyIOS="hangul-word"
        style={[styles.text, { color: colors.danger }]}
      >
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xxs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  text: { ...font.footnote, flex: 1 },
});
