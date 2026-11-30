import { useEffect } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";

/**
 * 레시피 폼 칸 바로 아래의 목표 범위 경고 (docs/design-v2.md 22.4): 같은 묶음 안 한 줄,
 * info.circle.fill + 4 + footnote warn (알림 줄 1.11 모양). 입력 오류 줄(danger)과 모양이 달라 저장을 막지 않는 것을 보인다.
 * 자리는 입력 오류 줄과 같다 (좌우 16, 위아래 8). 나오면 VoiceOver가 한 번 읽는다.
 */
export function TargetRangeWarning({ message }: { message: string }) {
  const colors = useColors();

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
  }, [message]);

  return (
    <View style={styles.row} accessible accessibilityLabel={message}>
      <SfSymbol
        name="info.circle.fill"
        textStyle="footnote"
        color={colors.warn}
      />
      <Text style={[styles.text, { color: colors.warn }]}>{message}</Text>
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
