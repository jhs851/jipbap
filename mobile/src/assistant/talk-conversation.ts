/**
 * 시트 안의 되묻기 대화 (design-v3 45장). 순수 값과 함수만 둔다. 서버의 대화 상태(api-v3 8.5)를 화면에 그릴 만큼만 들고 있다.
 * 대화 중간에는 아무것도 저장되지 않는다. 시트를 닫으면(앱이 꺼지면) 이 값도 사라진다 (45.8).
 */
import type { AssistantProposal } from "../../../domain/assistant-action.ts";
import type { ConversationInfo } from "../../../domain/conversation.ts";
import { LAST_TURN_NEXT, TWO_TURNS_LEFT } from "./conversation-messages";

/** 한 턴의 AI 응답. 레시피 초안은 시트를 닫으므로 턴으로 들고 있지 않다 (45.3) */
export type TurnReply =
  | { kind: "clarification"; text: string }
  | { kind: "proposal"; proposal: AssistantProposal };

export type TalkTurn = { userText: string; reply: TurnReply };

export type TalkConversation = {
  id: number;
  turns: readonly TalkTurn[];
  /** 지금까지 주고받은 수 (응답의 conversation.turn) */
  turn: number;
  limitReached: boolean;
  /**
   * 끝남 판 (45.5, 45.7): elsewhere = 다른 기기에서 끝남·지움(conversation_ended, not_found),
   * limit = 10번을 다 씀 (가) 또는 conversation_turn_limit. null이면 아래 막대에 입력칸이 있다
   */
  closed: "elsewhere" | "limit" | null;
};

export function replyHasLines(reply: TurnReply): boolean {
  return reply.kind === "proposal" && reply.proposal.lines.length > 0;
}

export function startConversation(
  userText: string,
  question: string,
  info: ConversationInfo,
): TalkConversation {
  return withReply(
    { id: info.id, turns: [], turn: 0, limitReached: false, closed: null },
    userText,
    { kind: "clarification", text: question },
    info,
  );
}

/**
 * 응답이 온 턴을 더한다. 10번째 응답이 할 일 목록이 아니면 서버가 대화를 끝냈다 (45.7 (가), api-v3 8.5).
 * 할 일 목록이면 (나): 대화는 열려 있고 그 목록은 적용된다.
 */
export function withReply(
  conversation: TalkConversation,
  userText: string,
  reply: TurnReply,
  info: ConversationInfo,
): TalkConversation {
  return {
    ...conversation,
    turns: [...conversation.turns, { userText, reply }],
    turn: info.turn,
    limitReached: info.limitReached,
    closed: info.limitReached && !replyHasLines(reply) ? "limit" : null,
  };
}

/** 이어 말할 수 있는 상태 (서버 open이고 10번을 다 쓰지 않음). 닫을 때 그만둘지 묻는 조건이다 (45.8) */
export function canContinue(conversation: TalkConversation): boolean {
  return conversation.closed === null && !conversation.limitReached;
}

/** 남은 횟수 알림 (45.7): 8번째 응답 뒤, 9번째 응답 뒤만 */
export function remainingTurnsNotice(
  conversation: TalkConversation,
): string | null {
  if (!canContinue(conversation)) return null;
  if (conversation.turn === 8) return TWO_TURNS_LEFT;
  if (conversation.turn === 9) return LAST_TURN_NEXT;
  return null;
}
