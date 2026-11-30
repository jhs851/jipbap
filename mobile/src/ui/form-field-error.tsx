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
};

/**
 * 입력 칸 바로 아래의 오류 줄 (docs/design-v2.md 1.7 "입력이 잘못됐을 때"): 같은 묶음 안 한 줄,
 * 앞에 exclamationmark.circle.fill 13 + 4 + footnote danger. 좌우 16, 위아래 8.
 */
export function FormFieldError({ message, focusToken }: FormFieldErrorProps) {
  const colors = useColors();
  const ref = useRef<HostInstance>(null);

  useEffect(() => {
    if (focusToken === undefined || ref.current === null) return;
    AccessibilityInfo.sendAccessibilityEvent(ref.current, "focus");
  }, [focusToken]);

  return (
    <View ref={ref} style={styles.row} accessible accessibilityLabel={message}>
      <SfSymbol
        name="exclamationmark.circle.fill"
        textStyle="footnote"
        color={colors.danger}
      />
      <Text style={[styles.text, { color: colors.danger }]}>{message}</Text>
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
