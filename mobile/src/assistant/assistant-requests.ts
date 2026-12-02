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
import type { RecipeDraft } from "../../../domain/recipe-draft.ts";
import { requestApi } from "../api/request-api";
import { timeout } from "../theme/tokens";

type ProposalSuccess =
  | { ok: true; proposal: AssistantProposal }
  | { ok: true; recipeDraft: RecipeDraft };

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
        // 묶음 가 줄(휴지통으로 숨기기, 남은 끼니 넣기)을 그릴 줄 안다 (api-v3 7.4)
        features: [BUNDLE_GA_CHAT_FEATURE],
      },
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

type ApplyRejected =
  | { ok: false; reason: "rejected"; rejected: ApplyRejection[] }
  | { ok: false; reason: "ai_disabled" | "ai_consent_required" };

/** 적용은 AI를 부르지 않는 쓰기라 20초 한도다 (1.17). */
export function applyProposal(lines: ApplyLine[]) {
  return requestApi<{ ok: true; applied: number }, ApplyRejected>(
    "/api/assistant/proposals/apply",
    {
      method: "POST",
      body: { lines },
      rejectionReasons: ["rejected", "ai_disabled", "ai_consent_required"],
      timeoutMs: timeout.write,
    },
  );
}
