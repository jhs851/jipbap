/**
 * 내 AI 상태 (docs/design-v2/07-assistant.md 14.2, design-v3 33.1). `GET /api/me`의 aiEnabled·aiConsent로 정한다.
 * - disabled: 심바가 켜지 않음 → 꺼진 막대, 경고창
 * - required: 켜졌고 동의 전 → 막대를 누르면 동의 시트
 * - outdated: 동의 전인데 이 앱의 문구 버전이 서버의 문구 버전보다 옛것 → 동의 시트 대신 "앱을 업데이트해 주세요".
 *   앱이 더 새것이면(서버가 새 버전을 먼저 받게 된 뒤 나온 앱, 설계 7.1의 2단계) 동의 시트를 띄우고 앱의 버전을 보낸다.
 *   버전은 날짜 글자(YYYY-MM-DD)라 글자 비교로 앞뒤를 정한다
 * - enabled: 켜졌고 동의함 → 대화 시트
 * - unknown: 아직 /api/me를 읽지 못함 (마지막으로 안 상태가 승인됨이라 기다리지 않고 연 때). 막대는 보통 모양, 누르면 다시 읽는다
 */
import type { MeView } from "../../../domain/api-responses.ts";
import { AI_CONSENT_TEXT_VERSION } from "./ai-messages";

export type AiState =
  | "unknown"
  | "disabled"
  | "required"
  | "outdated"
  | "enabled";

/**
 * `aiConsent`는 v3/after-b(B3-13)의 MeView에 있다. 메인의 타입에는 아직 없어 여기서만 넓혀 읽는다.
 * merge 뒤에는 MeView에 들어오므로 이 타입을 지운다 (F3-08 보고).
 */
type MeWithAiConsent = MeView & {
  aiConsent?: { required: boolean; version: string };
};

export function aiStateOf(me: MeView | null): AiState {
  if (me === null) return "unknown";
  if (!me.aiEnabled) return "disabled";
  const consent = (me as MeWithAiConsent).aiConsent;
  if (consent === undefined || !consent.required) return "enabled";
  return AI_CONSENT_TEXT_VERSION < consent.version ? "outdated" : "required";
}
