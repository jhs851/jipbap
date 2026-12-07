import type { Ref } from "react";
import {
  type HostInstance,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { font, fontScale, radius, size, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { useSheetGroupColors } from "../ui/sheet-group-colors";
import { aiBubbleLabel, myBubbleLabel } from "./conversation-messages";

type TalkBubbleProps = {
  /** mine: 내 말(오른쪽, accent), ai: AI 말(왼쪽, 시트 안 상자 바탕) */
  side: "mine" | "ai";
  text: string;
  /** 되묻기가 오면 VoiceOver 포커스를 옮길 자리 (45.11) */
  ref?: Ref<HostInstance>;
  /** AI 쪽 바탕. 없으면 시트 안 상자 바탕 (33.2-1). 바탕이 canvas인 화면(대화 기록 46.3)은 surface를 준다 (45.3 표) */
  aiBackground?: string;
};

/**
 * 말풍선 하나 (design-v3 45.3): 모서리 radius.group, 위아래 8·좌우 12, body. 반대쪽 빈 폭 size.bubbleInset 48
 * (글자 배율 1.5 이상이면 space.md 16). 글은 그대로, 줄 바꿈을 지키고 자르지 않는다. 길게 눌러 복사한다.
 * 둘은 자리와 VoiceOver 이름("내 말, …" / "AI, …")으로 구분된다 (색만으로 가르지 않는다).
 */
export function TalkBubble({ side, text, ref, aiBackground }: TalkBubbleProps) {
  const colors = useColors();
  const group = useSheetGroupColors().group;
  const inset =
    useWindowDimensions().fontScale >= fontScale.stackAt
      ? space.md
      : size.bubbleInset;
  const mine = side === "mine";
  return (
    <View
      style={[
        styles.row,
        mine
          ? { paddingLeft: inset, alignItems: "flex-end" }
          : { paddingRight: inset, alignItems: "flex-start" },
      ]}
    >
      <View
        ref={ref}
        accessible
        accessibilityLabel={mine ? myBubbleLabel(text) : aiBubbleLabel(text)}
        testID={mine ? "talk-bubble-mine" : "talk-bubble-ai"}
        style={[
          styles.bubble,
          { backgroundColor: mine ? colors.accent : (aiBackground ?? group) },
        ]}
      >
        <Text
          lineBreakStrategyIOS="hangul-word"
          selectable
          style={[styles.text, { color: mine ? colors.onAccent : colors.ink }]}
        >
          {text}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { width: "100%" },
  bubble: {
    borderRadius: radius.group,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
  },
  text: { ...font.body },
});
