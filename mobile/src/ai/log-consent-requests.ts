/**
 * 말로 시키기 기록 동의 (docs/api-v3.md 19.5, design-v3 33.3, v2 14.5).
 * - 켜기 `POST /api/me/assistant-log-consent` `{ version }`: version은 이 앱에 든 기록 문구의 버전 (서버 값을 그대로 보내지 않는다).
 *   거절 순서 403 ai_disabled → 403 ai_consent_required → 400 invalid_input
 * - 끄기 `DELETE /api/me/assistant-log-consent`: 서버가 그 사람의 기록을 모두 지운다. AI 검사 없음
 */
import { requestApi } from "../api/request-api";
import { LOG_CONSENT_TEXT_VERSION } from "./log-consent-messages";

export type LogConsentAgreeResult =
  | "success"
  /** 400 invalid_input: 이 앱의 기록 문구 버전을 서버가 받지 않음 */
  | "outdated"
  | "ai_disabled"
  | "ai_consent_required"
  | "offline"
  | "failed";

export async function agreeToLogConsent(): Promise<LogConsentAgreeResult> {
  const result = await requestApi<
    { ok: true },
    {
      ok: false;
      reason: "invalid_input" | "ai_disabled" | "ai_consent_required";
    }
  >("/api/me/assistant-log-consent", {
    method: "POST",
    body: { version: LOG_CONSENT_TEXT_VERSION },
    rejectionReasons: ["invalid_input", "ai_disabled", "ai_consent_required"],
  });
  if (result.kind === "success") return "success";
  if (result.kind === "rejected") {
    return result.body.reason === "invalid_input"
      ? "outdated"
      : result.body.reason;
  }
  return result.network === true ? "offline" : "failed";
}

export async function withdrawLogConsent(): Promise<
  "success" | "offline" | "failed"
> {
  const result = await requestApi<{ ok: true }>(
    "/api/me/assistant-log-consent",
    { method: "DELETE" },
  );
  if (result.kind === "success") return "success";
  return result.kind === "unexpected" && result.network === true
    ? "offline"
    : "failed";
}
