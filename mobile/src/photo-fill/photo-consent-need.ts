/**
 * 사진으로 채우기를 누를 때 사진을 보내기 전에 무엇을 먼저 보일지 (design-v3 60.1 표, 60.7 "언제 나오나").
 * 마지막으로 읽은 `/api/me`로 정한다. 그사이 바뀐 것은 서버 거절(60.5)로 안다.
 * - disabled: AI 꺼짐 → 경고창
 * - outdated: 동의 전인데 앱 문구가 서버보다 옛것 → "앱을 업데이트해 주세요" (33.1)
 * - consent: 동의한 적 없음·거둠 → 보통 동의 시트
 * - reconsent-photo: 옛 버전에만 동의, 서버는 아직 그 동의로 다른 AI를 받음(B3-71 1단계) → 다시 동의 판 1
 * - reconsent: 옛 버전에만 동의, 서버도 동의 전으로 봄(B3-71 3단계 뒤) → 다시 동의 판 2
 * - ready: 바로 액션 시트. /api/me를 아직 못 읽었거나 agreedVersion을 주지 않는 서버도 여기 (서버가 거절하면 그때 묻는다)
 * 버전 비교는 날짜 글자 순서다 (33.1).
 */
import type { MeView } from "../../../domain/api-responses.ts";
import { AI_CONSENT_TEXT_VERSION } from "../ai/ai-messages";

export type PhotoConsentNeed =
  | "ready"
  | "disabled"
  | "outdated"
  | "consent"
  | "reconsent-photo"
  | "reconsent";

export function photoConsentNeedOf(me: MeView | null): PhotoConsentNeed {
  if (me === null) return "ready";
  if (!me.aiEnabled) return "disabled";
  const { required, version, agreedVersion } = me.aiConsent;
  if (required) {
    if (AI_CONSENT_TEXT_VERSION < version) return "outdated";
    return agreedVersion === undefined || agreedVersion === null
      ? "consent"
      : "reconsent";
  }
  if (
    agreedVersion !== undefined &&
    agreedVersion !== null &&
    agreedVersion < AI_CONSENT_TEXT_VERSION
  ) {
    return "reconsent-photo";
  }
  return "ready";
}
