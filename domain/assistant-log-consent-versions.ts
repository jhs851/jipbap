/**
 * 말로 시키기 기록 동의의 문구 버전 (v3 묶음 바 B3-75, docs/api-v3.md 19.5, decisions 454행 Q-V3-60 A). 값만 둔다. 앱도 import한다.
 * 상태 계산은 domain/assistant-log.ts. 값을 따로 둔 것은 테스트가 이 모듈만 vi.mock으로 바꿔 버전을 넣게 하려는 것이다.
 *
 * **D3-38 문구가 확정되기 전에는 받는 목록이 비어 있다.** 그동안 동의 주소는 늘 invalid_input이라 운영 기록은 0줄이다(★21).
 * 첫 버전은 D3-38 문구와 같은 날짜 글자로 넣는다(기록 항목이 AI 동의 시트 안에 들어가므로 그 시트 문구 버전과 맞춘다, 19.5).
 */

/** 기록 동의의 받는(유효한) 문구 버전. */
export const ASSISTANT_LOG_CONSENT_VERSIONS: readonly string[] = [];

/** `GET /api/me`의 assistantLogConsent.version: 지금 앱이 보여 줄 문구 버전. 늘 받는 목록 안이고, 목록이 비어 있으면 null. */
export const ASSISTANT_LOG_CONSENT_VERSION: string | null = null;

/**
 * E2E 서버에서만 받는 시험 버전 (몸 정보 동의의 BODY_CONSENT_E2E_VERSION과 같은 막음: Vercel 아님 + 오늘 고정 + E2E용 로컬 DB).
 * 섞임 검사·Maestro가 첫 버전 전에도 동의 흐름을 지나게 한다. 날짜 모양이 아니라 실제 문구 버전과 겹치지 않는다.
 */
export const ASSISTANT_LOG_CONSENT_E2E_VERSION = "e2e-test";
