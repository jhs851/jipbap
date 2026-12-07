/**
 * 몸 정보 동의 둘 (docs/api-v3.md 8.2·8.5, design-v3 47.2·47.4).
 * - ① `POST`·`DELETE /api/me/body-storage-consent`, ② `POST`·`DELETE /api/me/body-ai-consent`
 * - 보내는 버전은 늘 `/api/me`의 bodyConsent.{storage|ai}.version이다 (B3-47 전, E2E에서는 "e2e-test", 47.1).
 *   서버가 그 버전을 받지 않으면 400 invalid_input
 * - ② 동의는 ① 유효 → AI 켜짐 → AI 동의 → 버전 순서로 거절한다 (403 body_consent_required · ai_disabled · ai_consent_required)
 */
import type { BodyConsentKind } from "../../../domain/body-consent.ts";
import { requestApi } from "../api/request-api";

export type BodyConsentAgreeResult =
  | "success"
  /** 400 invalid_input: 서버가 그 버전을 더는 받지 않음 → 업데이트 경고창 (47.1) */
  | "outdated"
  /** 403 ai_disabled (②만) */
  | "ai_disabled"
  /** 403 ai_consent_required (②만) */
  | "ai_consent_required"
  /** 403 body_consent_required (②만, 그사이 ①을 거둠) */
  | "body_consent_required"
  | "offline"
  | "failed";

const PATHS: Record<BodyConsentKind, string> = {
  body_storage: "/api/me/body-storage-consent",
  body_ai: "/api/me/body-ai-consent",
};

type AgreeRejection = {
  ok: false;
  reason:
    | "invalid_input"
    | "ai_disabled"
    | "ai_consent_required"
    | "body_consent_required";
};

export async function agreeToBodyConsent(
  kind: BodyConsentKind,
  version: string,
): Promise<BodyConsentAgreeResult> {
  const result = await requestApi<{ ok: true }, AgreeRejection>(PATHS[kind], {
    method: "POST",
    body: { version },
    rejectionReasons:
      kind === "body_storage"
        ? ["invalid_input"]
        : [
            "invalid_input",
            "ai_disabled",
            "ai_consent_required",
            "body_consent_required",
          ],
  });
  if (result.kind === "success") return "success";
  if (result.kind === "rejected") {
    return result.body.reason === "invalid_input"
      ? "outdated"
      : result.body.reason;
  }
  return result.network === true ? "offline" : "failed";
}

export async function withdrawBodyConsent(
  kind: BodyConsentKind,
): Promise<"success" | "offline" | "failed"> {
  const result = await requestApi<{ ok: true }>(PATHS[kind], {
    method: "DELETE",
  });
  if (result.kind === "success") return "success";
  return result.kind === "unexpected" && result.network === true
    ? "offline"
    : "failed";
}
