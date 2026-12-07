import { StyleSheet, View } from "react-native";
import type { ConversationTurnView } from "../../../domain/conversation.ts";
import { todayInKorea } from "../../../domain/today.ts";
import type { LineFormatContext } from "../assistant/assistant-line-format";
import { PastLinesCard } from "../assistant/past-lines-card";
import { TalkBubble } from "../assistant/talk-bubble";
import { space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import { appliedMarks } from "./applied-lines";
import { RECIPE_DRAFT_REPLY } from "./history-messages";

type ConversationTurnProps = {
  turn: ConversationTurnView;
  format: LineFormatContext;
};

/**
 * 기록의 턴 하나 (design-v3 46.3): 내 말 말풍선 → 8 → 응답. 45.3의 말풍선·지난 할 일 칸 그대로이고,
 * 화면 바탕이 canvas라 AI 쪽 바탕은 surface. 적용한 턴이면 지난 할 일 칸의 줄마다 적용 표시.
 * "다음 주" 같은 글은 그 턴이 오간 날 기준으로 쓴다 (본 날이 아니라 말한 날의 뜻이 남게).
 */
export function ConversationTurn({ turn, format }: ConversationTurnProps) {
  const colors = useColors();
  const said = { ...format, today: todayInKorea(new Date(turn.at)) };
  const reply =
    turn.replyKind === "recipe_draft" ? RECIPE_DRAFT_REPLY : turn.replyText;
  const lines = turn.replyLines;
  const hasLines =
    lines !== null && (lines.lines.length > 0 || lines.notes.length > 0);
  return (
    <View style={styles.turn}>
      <TalkBubble side="mine" text={turn.userText} />
      {reply !== null && (
        <TalkBubble side="ai" text={reply} aiBackground={colors.surface} />
      )}
      {hasLines && (
        <PastLinesCard
          lines={lines.lines}
          notes={lines.notes}
          format={said}
          marks={appliedMarks(lines.lines, turn.appliedLines)}
          background={colors.surface}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  turn: { gap: space.xs },
});
