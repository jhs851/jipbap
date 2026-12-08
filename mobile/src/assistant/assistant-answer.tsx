import type { Ref } from "react";
import { type HostInstance, StyleSheet, Text, View } from "react-native";
import { font, radius, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { useSheetGroupColors } from "../ui/sheet-group-colors";
import { ANSWER_BEFORE_APPLY, ANSWER_HEADER } from "./assistant-messages";

type AssistantAnswerProps = {
  answer: string;
  /** 할 일 줄도 함께 왔으면 "답은 적용하기 전 식단 기준입니다." (18.3, api-v2 10.11) */
  withLines: boolean;
  /** 결과가 오면 VoiceOver 포커스를 옮길 머리 (답이 맨 위일 때, 16.10) */
  headerRef?: Ref<HostInstance>;
};

/**
 * 답 칸 (docs/design-v2.md 18.3, F2-36): 머리 **답**(headline) + 8 + 묶음 칸 하나에 서버가 준 글 그대로(body ink, 안쪽 16).
 * 줄 바꿈을 지키고 자르지 않는다. 길게 눌러 복사할 수 있다. 답의 날·메뉴는 누를 수 없다.
 */
export function AssistantAnswer({
  answer,
  withLines,
  headerRef,
}: AssistantAnswerProps) {
  const colors = useColors();
  // 시트 안 묶음 바탕: 밝은 화면 canvas, 어두운 화면 surfaceMuted (design-v3 33.2-1, 45.1)
  const group = useSheetGroupColors().group;
  return (
    <View testID="assistant-answer">
      <Text
        lineBreakStrategyIOS="hangul-word"
        ref={headerRef}
        accessibilityRole="header"
        style={[styles.header, { color: colors.ink }]}
      >
        {ANSWER_HEADER}
      </Text>
      <View style={[styles.box, { backgroundColor: group }]}>
        <Text
          lineBreakStrategyIOS="hangul-word"
          selectable
          style={[styles.answer, { color: colors.ink }]}
        >
          {answer}
        </Text>
      </View>
      {withLines && (
        <Text
          lineBreakStrategyIOS="hangul-word"
          style={[styles.basis, { color: colors.inkMuted }]}
        >
          {ANSWER_BEFORE_APPLY}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { ...font.headline, marginBottom: space.xs },
  box: { borderRadius: radius.group, padding: space.md },
  answer: { ...font.body },
  basis: { ...font.footnote, marginTop: space.xxs },
});
