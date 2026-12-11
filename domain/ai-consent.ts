/**
 * AI 첫 사용 동의의 문구 버전 (v3 B3-13·14, docs/v3-auth-design.md 7.1). 순수 값만 둔다. 앱도 import한다.
 *
 * 앱에 든 동의 문구와 서버의 버전은 짝이다. 문구를 바꿀 때는 설계 7.1의 세 단계를 따른다.
 * 1. 서버: 새 버전을 AI_CONSENT_VERSIONS에 더한다(옛 버전도 남김). AI_CONSENT_VERSION은 아직 옛 버전이다.
 * 2. 앱: 새 문구와 새 버전을 담아 낸다. 새 앱으로 동의한 사람은 새 버전으로 기록된다. 그 뒤 AI_CONSENT_VERSION을 새 버전으로 바꾼다.
 * 3. 서버: 옛 앱이 다 사라진 뒤 옛 버전을 AI_CONSENT_VERSIONS에서 뺀다. 옛 버전에 동의한 사람은 다음 AI 사용 전에 다시 동의한다.
 *
 * 받는 목록 안의 버전에 동의했고 거두지 않았으면 "지금 버전의 동의가 있다"로 본다 (data/ai-consent.ts).
 */

/**
 * 받는(유효한) 동의 문구 버전. 저장은 앱이 보낸 버전 그대로 한다.
 * 묶음 바 B3-71 1단계 (2026-12-11, api-v3 15.1): 사진으로 영양 채우기 문구 `2026-12-11`을 더했다. 옛 `2026-12-07`도 남긴다.
 * 3단계(심바가 1월 빌드를 깐 뒤, 따로 허락): `2026-12-07`을 빼고 AI_CONSENT_VERSION을 `2026-12-11`로 바꾼다.
 */
export const AI_CONSENT_VERSIONS: readonly string[] = [
  "2026-12-07",
  "2026-12-11",
];

/**
 * 사진 판독(B3-70)을 받는 동의 버전: "보내는 것"에 포장지 영양성분표 사진이 든 문구 (design-v3 60.6, ★ 팀 기본값 13).
 * 1단계 동안 다른 AI(대화·초안·일요일)는 AI_CONSENT_VERSIONS의 어느 버전이든 되고, 사진만 이 목록의 동의를 요구한다.
 * 늘 AI_CONSENT_VERSIONS 안에 있다 (domain/ai-consent.b3-71.test.ts).
 */
export const AI_PHOTO_CONSENT_VERSIONS: readonly string[] = ["2026-12-11"];

/**
 * `GET /api/me`의 aiConsent.version: 지금 앱이 보여 줄 문구의 버전. 늘 AI_CONSENT_VERSIONS 안에 있다.
 * B3-47(묶음 나 첫 배포): 2단계와 3단계를 한 배포에서 했다 — 2026-12-01을 받는 목록에서 빼서 이미 동의한 사람도
 * 다음 AI 사용 전에 다시 동의한다(api-v3 8.2). 옛 앱(문구 2026-12-01)은 "앱을 업데이트해 주세요"를 본다(design-v3 33.1).
 */
export const AI_CONSENT_VERSION = "2026-12-07";
// B3-71 1단계: 아직 옛 버전이다. 빌드 8은 이 값보다 새 문구가 없으면 "앱을 업데이트해 주세요"를 보므로 3단계 전에는 올리지 않는다.

/** 앱이 보낸 동의 버전을 받는가. */
export function isAcceptedAiConsentVersion(
  version: unknown,
): version is string {
  return typeof version === "string" && AI_CONSENT_VERSIONS.includes(version);
}

/** 사진 판독을 받는 동의 버전인가. */
export function isPhotoAiConsentVersion(version: string): boolean {
  return AI_PHOTO_CONSENT_VERSIONS.includes(version);
}
