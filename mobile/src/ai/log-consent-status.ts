import type { MeView } from "../../../domain/api-responses.ts";
import type { AssistantLogConsentView } from "../../../domain/assistant-log.ts";
import { LOG_CONSENT_TEXT_VERSION } from "./log-consent-messages";

export type LogConsentStatus = AssistantLogConsentView["status"];

/**
 * 말로 시키기 기록 동의를 그릴 값 (design-v3 33.9 "보이는 때"). 칸이 없거나(옛 서버) 서버가 버전을 주지 않으면 null —
 * 시트 6-1과 설정 기록 묶음이 없고, 문장을 고르는 곳(46.x, 47.4)은 none과 같이 그린다.
 */
export function logConsentOf(
  me: MeView | null | undefined,
): (AssistantLogConsentView & { version: string }) | null {
  const consent = me?.assistantLogConsent;
  if (consent === undefined || consent.version === null) return null;
  return { status: consent.status, version: consent.version };
}

/** 문장을 고르는 곳의 기록 상태. 보이지 않는 때는 none */
export function logStatusOf(me: MeView | null | undefined): LogConsentStatus {
  return logConsentOf(me)?.status ?? "none";
}

/** 앱의 기록 문구가 서버의 지금 버전보다 옛것인가 (글자 순서, 33.1과 같은 비교). 그러면 켤 수 없다 */
export function isLogTextOutdated(serverVersion: string): boolean {
  return LOG_CONSENT_TEXT_VERSION < serverVersion;
}
