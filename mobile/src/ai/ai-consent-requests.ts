/**
 * AI 첫 사용 동의 (docs/api-v3.md 3.2, design-v3 33.3·v2 14.5).
 * - 동의 `POST /api/me/ai-consent` `{ version }`: version은 이 앱에 든 문구의 버전 (설계 7.1). 받지 않는 버전이면 400 invalid_input
 * - 거두기 `DELETE /api/me/ai-consent`
 */
import { requestApi } from "../api/request-api";
import { AI_CONSENT_TEXT_VERSION } from "./ai-messages";

export type ConsentWriteResult =
  | "success"
  /** 400 invalid_input: 이 앱의 문구 버전을 서버가 더는 받지 않음 (33.3) */
  | "outdated"
  /** 403 ai_disabled: 그사이 심바가 AI를 껐음 */
  | "disabled"
  | "offline"
  | "failed";

export async function agreeToAiConsent(): Promise<ConsentWriteResult> {
  const result = await requestApi<
    { ok: true },
    { ok: false; reason: "invalid_input" | "ai_disabled" }
  >("/api/me/ai-consent", {
    method: "POST",
    body: { version: AI_CONSENT_TEXT_VERSION },
    rejectionReasons: ["invalid_input", "ai_disabled"],
  });
  if (result.kind === "success") return "success";
  if (result.kind === "rejected") {
    return result.body.reason === "invalid_input" ? "outdated" : "disabled";
  }
  return result.network === true ? "offline" : "failed";
}

export async function withdrawAiConsent(): Promise<
  "success" | "offline" | "failed"
> {
  const result = await requestApi<{ ok: true }>("/api/me/ai-consent", {
    method: "DELETE",
  });
  if (result.kind === "success") return "success";
  return result.kind === "unexpected" && result.network === true
    ? "offline"
    : "failed";
}
