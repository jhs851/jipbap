/**
 * 말로 시키기 기록 (v3 묶음 바 바-9, docs/api-v3.md 19장, decisions 451~456행). 값과 순수 함수만 둔다. 앱도 import한다.
 *
 * - 기록 줄 하나 = 대화 막대로 들어와 AI를 부르기 시작한 요청 하나(한 문장 일, 대화 한 턴, 초안, 실패). 운영자가 AI 동작을 고치려고 읽는다.
 *   사용자에게 보이는 목록은 없다(Q-V3-62 A).
 * - 따로 받는 선택 동의(consent_records kind assistant_log)를 켠 사람 것만 남긴다. 끄면 그때까지의 기록을 모두 지운다(Q-V3-60 A).
 * - 남긴 때부터 90일(★20). 몸 정보 값은 가리고 내 문장은 그대로다(Q-V3-59 A, 19.2).
 */
import {
  ASSISTANT_LOG_CONSENT_E2E_VERSION,
  ASSISTANT_LOG_CONSENT_VERSION,
  ASSISTANT_LOG_CONSENT_VERSIONS,
} from "./assistant-log-consent-versions.ts";
import type { BodyConsentState, BodyConsentVersions } from "./body-consent.ts";

/** 길 (19.1): 한 문장 일 · 대화(되묻기로 시작한 첫 문장과 이어 말하기) · 레시피 초안. */
export const ASSISTANT_LOG_PATHS = [
  "sentence",
  "conversation",
  "recipe_draft",
] as const;
export type AssistantLogPath = (typeof ASSISTANT_LOG_PATHS)[number];

/** 들어온 주소: first = `POST /api/assistant/proposals`, continue = `POST /api/conversations/{id}/messages`. */
export const ASSISTANT_LOG_ENTRIES = ["first", "continue"] as const;
export type AssistantLogEntry = (typeof ASSISTANT_LOG_ENTRIES)[number];

/** 실패 사유 (19.1). 성공한 요청은 null. */
export const ASSISTANT_LOG_FAILURES = [
  "ai_failed",
  "too_many_steps",
  "body_ai_consent_required",
  "server_error",
] as const;
export type AssistantLogFailure = (typeof ASSISTANT_LOG_FAILURES)[number];

/** 적용 결과 (19.4). 할 일 목록이 아닌 줄은 null. */
export const ASSISTANT_LOG_APPLY_STATES = [
  "not_applied",
  "applied",
  "rejected",
  "unknown",
] as const;
export type AssistantLogApplyState =
  (typeof ASSISTANT_LOG_APPLY_STATES)[number];

/** 기록을 두는 기간: 남긴 때부터 90일 (★20, api-v3 19.6). 대화 기록(8.3)과 같은 길이, 기준점은 다르다. */
export const ASSISTANT_LOG_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * `GET /api/me`의 assistantLogConsent (19.5). 몸 정보 동의 한 칸과 같은 모양이다.
 * status: none(동의한 적 없음·끔) · agreed(유효) · outdated(끄지 않았지만 문구가 바뀌어 다시 동의 전). version: 지금 문구 버전(아직 없으면 null).
 */
export type AssistantLogConsentView = BodyConsentState;

/**
 * 기록 동의의 버전. e2e가 참이면(E2E 서버, data/assistant-log-consent.ts가 정함) 시험 버전도 받고, 지금 문구 버전이 아직 없으면
 * 시험 버전을 지금 버전으로 알린다. 운영·개발 서버는 목록 그대로다(D3-38 전에는 비어 있음).
 */
export function assistantLogConsentVersionsOf(options: {
  e2e: boolean;
}): BodyConsentVersions {
  if (!options.e2e) {
    return {
      accepted: ASSISTANT_LOG_CONSENT_VERSIONS,
      current: ASSISTANT_LOG_CONSENT_VERSION,
    };
  }
  return {
    accepted: [
      ...ASSISTANT_LOG_CONSENT_VERSIONS,
      ASSISTANT_LOG_CONSENT_E2E_VERSION,
    ],
    current: ASSISTANT_LOG_CONSENT_VERSION ?? ASSISTANT_LOG_CONSENT_E2E_VERSION,
  };
}
