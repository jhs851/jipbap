/**
 * 말로 시키기 API (docs/api-v2.md 10.7·10.8·10.9). 세션 쿠키로 누구인지 안다 (v3, 잠금 풀기 값은 없어졌다).
 * 응답은 requestApi가 api-v2 2.2대로 나눈다. 403 ai_disabled·ai_consent_required(api-v3 2장), 400 invalid_input, 413은
 * 문구가 따로 있어 거절로 받는다 (16.12-1, v2 14.6).
 */
import {
  type ApplyLine,
  type ApplyRejection,
  type AssistantProposal,
  BUNDLE_GA_CHAT_FEATURE,
} from "../../../domain/assistant-action.ts";
import {
  type ClarificationStarted,
  CONVERSATION_FEATURE,
} from "../../../domain/conversation.ts";
import type { RecipeDraft } from "../../../domain/recipe-draft.ts";
import { requestApi } from "../api/request-api";
import { timeout } from "../theme/tokens";

type ProposalSuccess =
  | { ok: true; proposal: AssistantProposal }
  | { ok: true; recipeDraft: RecipeDraft }
  /** 되묻기: 대화가 생겼다 (v3 api-v3 8.5, design-v3 45.2) */
  | ClarificationStarted;

type ProposalRejection = {
  ok: false;
  reason:
    | "too_many_steps"
    | "ai_failed"
    | "ai_disabled"
    | "ai_consent_required"
    | "invalid_input"
    | "payload_too_large";
};

export function requestProposal(input: {
  text: string;
  viewedWeek: string;
  selectedDay: string | null;
  /** 같은 글을 다시 보내는 동안 같은 키 (api-v3 8.4, design-v3 45.5) */
  idempotencyKey: string;
  signal: AbortSignal;
}) {
  return requestApi<ProposalSuccess, ProposalRejection>(
    "/api/assistant/proposals",
    {
      method: "POST",
      body: {
        text: input.text,
        viewedWeek: input.viewedWeek,
        selectedDay: input.selectedDay,
        // 묶음 가 줄(휴지통으로 숨기기, 남은 끼니 넣기)을 그릴 줄 안다 (api-v3 7.4). 되묻기 대화를 그릴 줄 안다 (8.5·8.7)
        features: [BUNDLE_GA_CHAT_FEATURE, CONVERSATION_FEATURE],
      },
      idempotencyKey: input.idempotencyKey,
      rejectionReasons: [
        "too_many_steps",
        "ai_failed",
        "ai_disabled",
        "ai_consent_required",
        "invalid_input",
        "payload_too_large",
      ],
      // 60초가 지나면 실패로 본다 (16.3)
      timeoutMs: timeout.assistant,
      signal: input.signal,
    },
  );
}

export type ApplyRejected =
  | { ok: false; reason: "rejected"; rejected: ApplyRejection[] }
  | { ok: false; reason: "ai_disabled" | "ai_consent_required" }
  /** 대화의 적용 (conversationId를 실었을 때만, api-v3 8.5): 끝난 대화·없는 대화. 아무것도 저장하지 않았다 */
  | { ok: false; reason: "conversation_ended" | "not_found" };

/**
 * 적용은 AI를 부르지 않는 쓰기라 20초 한도다 (1.17).
 * 대화의 할 일 목록이면 conversationId를 싣는다 (design-v3 45.6). 한 문장 일은 v2와 같은 본문이다.
 */
export function applyProposal(
  lines: ApplyLine[],
  conversationId: number | null = null,
) {
  return requestApi<{ ok: true; applied: number }, ApplyRejected>(
    "/api/assistant/proposals/apply",
    {
      method: "POST",
      body: conversationId === null ? { lines } : { lines, conversationId },
      rejectionReasons:
        conversationId === null
          ? ["rejected", "ai_disabled", "ai_consent_required"]
          : [
              "rejected",
              "ai_disabled",
              "ai_consent_required",
              "conversation_ended",
              "not_found",
            ],
      timeoutMs: timeout.write,
    },
  );
}
