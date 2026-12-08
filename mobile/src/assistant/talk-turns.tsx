import type { ReactNode, Ref } from "react";
import { type HostInstance, StyleSheet, Text, View } from "react-native";
import type { AssistantProposal } from "../../../domain/assistant-action.ts";
import { font, space } from "../theme/tokens";
import { useColors } from "../theme/use-colors";
import type { LineFormatContext } from "./assistant-line-format";
import { ANSWER_BEFORE_APPLY } from "./assistant-messages";
import { PastLinesCard } from "./past-lines-card";
import { TalkBubble } from "./talk-bubble";
import type { TalkTurn } from "./talk-conversation";

type TalkTurnsProps = {
  turns: readonly TalkTurn[];
  format: LineFormatContext;
  /** 마지막 응답의 할 일 목록·사유 결과 영역 (v2 16.4 그대로, 답은 말풍선으로 빼고 넘긴다) */
  renderLastResult: (proposal: AssistantProposal) => ReactNode;
  /** 마지막 AI 말풍선 (되묻기가 오면 VoiceOver 포커스, 45.11) */
  lastAiRef: Ref<HostInstance>;
  /** 턴마다 내 말 말풍선의 위치 (새 응답이 오면 그 턴의 내 말이 보이는 영역 맨 위에 오게, 45.2) */
  onTurnLayout: (index: number, y: number) => void;
  /** 턴마다 AI 응답이 시작하는 자리(턴 안, 내 말 말풍선 아래 8). 큰 글자에서는 새 응답 때 여기로 스크롤한다 (45.2) */
  onReplyOffset: (index: number, offset: number) => void;
};

/**
 * 주고받은 말 (design-v3 45.2·45.3): 턴 순서대로 내 말 → 8 → AI 응답, 턴 사이 16.
 * 응답이 할 일 목록·사유이면 마지막 턴은 결과 영역(내 말 아래 24, 시트 폭 전체), 지난 턴은 지난 할 일 칸이다.
 * 답은 말풍선이고, 마지막 턴에 할 일 줄도 함께 왔으면 v2 18.3 각주를 그 아래 4에 둔다.
 */
export function TalkTurns({
  turns,
  format,
  renderLastResult,
  lastAiRef,
  onTurnLayout,
  onReplyOffset,
}: TalkTurnsProps) {
  const colors = useColors();
  return (
    <View style={styles.turns}>
      {turns.map((turn, index) => {
        const last = index === turns.length - 1;
        const { reply } = turn;
        const proposal = reply.kind === "proposal" ? reply.proposal : null;
        const answer = proposal?.answer ?? null;
        const hasResult =
          proposal !== null &&
          (proposal.lines.length > 0 ||
            proposal.notes.length > 0 ||
            answer === null);
        return (
          <View
            // biome-ignore lint/suspicious/noArrayIndexKey: 턴은 뒤에 더해지기만 하고 순서가 바뀌지 않는다
            key={index}
            onLayout={(event) =>
              onTurnLayout(index, event.nativeEvent.layout.y)
            }
            style={styles.turn}
          >
            <View
              onLayout={(event) =>
                onReplyOffset(index, event.nativeEvent.layout.height + space.xs)
              }
            >
              <TalkBubble side="mine" text={turn.userText} />
            </View>
            {reply.kind === "clarification" && (
              <TalkBubble
                side="ai"
                text={reply.text}
                ref={last ? lastAiRef : undefined}
              />
            )}
            {answer !== null && (
              <View>
                <TalkBubble
                  side="ai"
                  text={answer}
                  ref={last ? lastAiRef : undefined}
                />
                {last && proposal !== null && proposal.lines.length > 0 && (
                  <Text
                    lineBreakStrategyIOS="hangul-word"
                    style={[styles.basis, { color: colors.inkMuted }]}
                  >
                    {ANSWER_BEFORE_APPLY}
                  </Text>
                )}
              </View>
            )}
            {proposal !== null &&
              hasResult &&
              (last ? (
                <View style={styles.result}>
                  {renderLastResult({ ...proposal, answer: null })}
                </View>
              ) : (
                <PastLinesCard
                  lines={proposal.lines}
                  notes={proposal.notes}
                  format={format}
                />
              ))}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  turns: { gap: space.md },
  turn: { gap: space.xs },
  basis: { ...font.footnote, marginTop: space.xxs },
  // 결과 영역은 내 말 아래 24 (turn의 gap 8 + 16)
  result: { marginTop: space.md },
});
