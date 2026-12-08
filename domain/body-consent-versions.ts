/**
 * 몸 정보 동의 둘의 문구 버전 (v3 묶음 나 B3-40, docs/api-v3.md 8.2). 값만 둔다. 앱도 import한다.
 * 상태 계산은 domain/body-consent.ts. 값을 따로 둔 것은 테스트가 이 모듈만 vi.mock으로 바꿔 버전을 넣게 하려는 것이다.
 *
 * 앱에 든 동의 문구와 서버의 버전은 짝이다. 올리는 순서는 AI 동의와 같다(domain/ai-consent.ts, 설계 7.1).
 * 첫 버전은 B3-47(묶음 나 첫 배포)에서 D3-16 문구(design-v3 47.0)와 같은 날짜 2026-12-07로 넣었다 (359행).
 * 이 값이 운영에 나가는 push가 운영에서 몸 정보 저장을 켠다 (공통 사실 5).
 */

/** ① 몸 정보 저장 동의의 받는(유효한) 문구 버전. */
export const BODY_STORAGE_CONSENT_VERSIONS: readonly string[] = [
  "2026-12-07",
];

/** `GET /api/me`의 bodyConsent.storage.version: 지금 앱이 보여 줄 ① 문구 버전. 늘 받는 목록 안이고, 목록이 비어 있으면 null. */
export const BODY_STORAGE_CONSENT_VERSION: string | null = "2026-12-07";

/** ② 몸 정보 AI 전송 동의의 받는(유효한) 문구 버전. */
export const BODY_AI_CONSENT_VERSIONS: readonly string[] = ["2026-12-07"];

/** `GET /api/me`의 bodyConsent.ai.version: 지금 앱이 보여 줄 ② 문구 버전. 늘 받는 목록 안이고, 목록이 비어 있으면 null. */
export const BODY_AI_CONSENT_VERSION: string | null = "2026-12-07";

/**
 * E2E 서버에서만 받는 ①·② 시험 버전 (심바 2026-12-07, B3-40 후속 (가)). 섞임 검사·Maestro가 B3-47 전에도 동의 흐름을 지나게 한다.
 * 받는 곳은 data/body-consent.ts의 bodyConsentVersions뿐이고, 가짜 AI 대본과 같은 막음(Vercel 아님 + 오늘 고정 + E2E용 로컬 DB)일 때만이다.
 * 운영·개발 서버에서는 받지 않는다. 날짜 모양이 아니라서 실제 문구 버전과 겹치지 않는다.
 */
export const BODY_CONSENT_E2E_VERSION = "e2e-test";
