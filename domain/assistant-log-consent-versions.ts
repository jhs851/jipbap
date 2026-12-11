/**
 * 말로 시키기 기록 동의의 문구 버전 (v3 묶음 바 B3-75, docs/api-v3.md 19.5, decisions 454행 Q-V3-60 A). 값만 둔다. 앱도 import한다.
 * 상태 계산은 domain/assistant-log.ts. 값을 따로 둔 것은 테스트가 이 모듈만 vi.mock으로 바꿔 버전을 넣게 하려는 것이다.
 *
 * 첫 버전 `2026-12-11`은 D3-38이 정한 문구 버전이다(design-v3 33.9 "문구 버전", B3-80). 기록 항목이 AI 동의 시트 안에 들어가므로
 * 그 시트 문구 버전과 같은 날짜 글자다(19.5). 1월 빌드 전이라 이 버전에 동의한 사람이 없으면, 문구를 고쳐도 값은 그대로 둔다(33.4와 같은 기준).
 */

/** 기록 동의의 받는(유효한) 문구 버전. */
export const ASSISTANT_LOG_CONSENT_VERSIONS: readonly string[] = ["2026-12-11"];

/** `GET /api/me`의 assistantLogConsent.version: 지금 앱이 보여 줄 문구 버전. 늘 받는 목록 안이고, 목록이 비어 있으면 null. */
export const ASSISTANT_LOG_CONSENT_VERSION: string | null = "2026-12-11";

/**
 * E2E 서버에서만 받는 시험 버전 (몸 정보 동의의 BODY_CONSENT_E2E_VERSION과 같은 막음: Vercel 아님 + 오늘 고정 + E2E용 로컬 DB).
 * 섞임 검사·Maestro가 E2E 서버에서 동의 흐름을 지나게 한다(B3-75 때 첫 버전 전부터 둠). 날짜 모양이 아니라 실제 문구 버전과 겹치지 않는다.
 */
export const ASSISTANT_LOG_CONSENT_E2E_VERSION = "e2e-test";
