import { useEffect } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { SfSymbol } from "../ui/sf-symbol";

/**
 * 레시피 폼 칸 바로 아래의 목표 범위 경고 (docs/design-v2.md 22.4): 같은 묶음 안 한 줄,
 * info.circle.fill + 4 + footnote warn (알림 줄 1.11 모양). 입력 오류 줄(danger)과 모양이 달라 저장을 막지 않는 것을 보인다.
 * 자리는 입력 오류 줄과 같다 (좌우 16, 위아래 8). 나오면 VoiceOver가 한 번 읽는다 (읽던 말 뒤에 줄을 세워).
 * 점심·저녁 레시피가 두 끼 모두 벗어나면 줄 둘을 쌓는다 (사이 4, design-v3 37.2).
 */
export function TargetRangeWarning({
  messages,
}: {
  messages: readonly string[];
}) {
  const colors = useColors();
  const joined = messages.join(" ");

  // 줄을 세워 읽는다: 계산 뒤에는 결과 줄 문장을 끊지 않고 그 뒤에 (04-recipes 15.3 "계산 뒤 화면 자리" VoiceOver)
  useEffect(() => {
    AccessibilityInfo.announceForAccessibilityWithOptions(joined, {
      queue: true,
    });
  }, [joined]);

  return (
    <View style={styles.block}>
      {messages.map((message) => (
        <View
          key={message}
          style={styles.row}
          accessible
          accessibilityLabel={message}
        >
          <SfSymbol
            name="info.circle.fill"
            textStyle="footnote"
            color={colors.warn}
          />
          <Text
            lineBreakStrategyIOS="hangul-word"
            style={[styles.text, { color: colors.warn }]}
          >
            {message}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: space.xxs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.xxs,
  },
  text: { ...font.footnote, flex: 1 },
});
