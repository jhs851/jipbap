/**
 * 되묻기 대화의 API (v3 B3-38, docs/api-v3.md 8.4·8.5·8.6): 이어 말하기와 그만두기.
 * 응답은 requestApi가 api-v2 2.2대로 나눈다. 목록 밖의 거절은 예상 못 한 오류다.
 */
import type { AssistantProposal } from "../../../domain/assistant-action.ts";
import type {
  AssistantClarification,
  ConversationInfo,
} from "../../../domain/conversation.ts";
import type { RecipeDraft } from "../../../domain/recipe-draft.ts";
import { requestApi } from "../api/request-api";
import { talkFeatures } from "./assistant-requests";

export type ConversationReplySuccess = {
  ok: true;
  conversation: ConversationInfo;
} & (
  | { proposal: AssistantProposal }
  | { clarification: AssistantClarification }
  | { recipeDraft: RecipeDraft }
);

export type ConversationMessageRejected = {
  ok: false;
  reason:
    | "not_found"
    | "conversation_ended"
    | "conversation_turn_limit"
    | "turn_in_progress"
    | "too_many_steps"
    | "ai_failed"
    | "ai_disabled"
    | "ai_consent_required"
    | "invalid_input"
    | "payload_too_large"
    /** ② 몸 정보 AI 전송 동의가 필요함 (200, 턴으로 세지 않음, design-v3 50.2) */
    | "body_ai_consent_required";
};

/** 이어 말하기. 같은 말을 다시 보내는 동안 같은 키를 쓴다 (api-v3 8.4) */
export function continueConversation(input: {
  conversationId: number;
  text: string;
  viewedWeek: string;
  selectedDay: string | null;
  idempotencyKey: string;
  /** 처음 보낸 때부터 남은 시간 (design-v3 45.5: 60초 안에서만 다시 보낸다) */
  timeoutMs: number;
  signal: AbortSignal;
  /** 몸 정보 줄을 그릴 줄 안다고 알린다 (design-v3 50.0) */
  bodyInfo: boolean;
}) {
  return requestApi<ConversationReplySuccess, ConversationMessageRejected>(
    `/api/conversations/${input.conversationId}/messages`,
    {
      method: "POST",
      body: {
        text: input.text,
        viewedWeek: input.viewedWeek,
        selectedDay: input.selectedDay,
        features: talkFeatures(input.bodyInfo),
      },
      rejectionReasons: [
        "not_found",
        "conversation_ended",
        "conversation_turn_limit",
        "turn_in_progress",
        "too_many_steps",
        "ai_failed",
        "ai_disabled",
        "ai_consent_required",
        "invalid_input",
        "payload_too_large",
        "body_ai_consent_required",
      ],
      idempotencyKey: input.idempotencyKey,
      timeoutMs: input.timeoutMs,
      signal: input.signal,
    },
  );
}

/**
 * 대화를 그만둔다 (시트를 닫음, 새 대화로, 레시피 초안으로 감, 화면 안내 단추). 결과를 기다리지 않고 실패해도 문구가 없다:
 * 다음에 새 대화가 생기면 서버가 끝낸다 (design-v3 45.7·45.8, api-v3 8.9).
 */
export function endConversation(conversationId: number): void {
  void requestApi<{ ok: true }>(`/api/conversations/${conversationId}/end`, {
    method: "POST",
  });
}
