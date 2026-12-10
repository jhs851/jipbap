/**
 * 쿠팡 위험 안내 동의 (`POST /api/extension/auto-cart-consent` `{ version }`, api-v3 10.4 — 세션 쿠키도 받음).
 * version은 이 앱에 든 문구의 버전이다. 401은 requestApi가 앱의 로그인 끝남 처리로 넘긴다(54.3 실패 표).
 */
import { requestApi } from "../api/request-api";
import { AUTO_CART_CONSENT_TEXT_VERSION } from "./auto-cart-consent-text";

export type AutoCartConsentResult =
  | "success"
  /** 400 invalid_input: 서버가 이 버전을 받지 않음 → "앱을 업데이트해 주세요" */
  | "outdated"
  /** 403 auto_cart_disabled: 그사이 심바가 끔 */
  | "disabled"
  | "offline"
  | "failed";

export async function agreeToAutoCartConsent(): Promise<AutoCartConsentResult> {
  const result = await requestApi<
    { ok: true },
    { ok: false; reason: "invalid_input" | "auto_cart_disabled" }
  >("/api/extension/auto-cart-consent", {
    method: "POST",
    body: { version: AUTO_CART_CONSENT_TEXT_VERSION },
    rejectionReasons: ["invalid_input", "auto_cart_disabled"],
  });
  if (result.kind === "success") return "success";
  if (result.kind === "rejected") {
    return result.body.reason === "invalid_input" ? "outdated" : "disabled";
  }
  return result.network === true ? "offline" : "failed";
}
