/**
 * 말로 시키기 API (docs/api-v2.md 10.7·10.8·10.9). 두 API 모두 `Authorization: Bearer <잠금 풀기 값>`을 보낸다.
 * 응답은 requestApi가 api-v2 2.2대로 나눈다. 403 ai_locked, 400 invalid_input, 413은 문구가 따로 있어 거절로 받는다 (16.12-1).
 */
import type {
  ApplyLine,
  ApplyRejection,
  AssistantProposal,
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
    | "ai_locked"
    | "invalid_input"
    | "payload_too_large";
};

export function requestProposal(input: {
  text: string;
  viewedWeek: string;
  selectedDay: string | null;
  unlockKey: string;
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
      },
      bearer: input.unlockKey,
      rejectionReasons: [
        "too_many_steps",
        "ai_failed",
        "ai_locked",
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
  | { ok: false; reason: "ai_locked" };

/** 적용은 AI를 부르지 않는 쓰기라 20초 한도다 (1.17). */
export function applyProposal(lines: ApplyLine[], unlockKey: string) {
  return requestApi<{ ok: true; applied: number }, ApplyRejected>(
    "/api/assistant/proposals/apply",
    {
      method: "POST",
      body: { lines },
      bearer: unlockKey,
      rejectionReasons: ["rejected", "ai_locked"],
      timeoutMs: timeout.write,
    },
  );
}
