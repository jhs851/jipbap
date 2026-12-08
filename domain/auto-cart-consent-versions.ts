/**
 * 쿠팡 위험 안내 동의의 문구 버전 (묶음 라 B3-50, docs/api-v3.md 10.4). 값만 둔다. 앱·확장도 import한다.
 * 상태 계산은 domain/auto-cart-consent.ts. 값을 따로 둔 것은 테스트가 이 모듈만 vi.mock으로 바꿔 버전을 넣게 하려는 것이다
 * (몸 정보 동의의 domain/body-consent-versions.ts와 같은 방법).
 *
 * Safari 확장에 든 문구(design-v3 52.2)와 서버의 버전은 짝이다. 올리는 순서는 10.4의 세 단계(AI 동의와 같음)다.
 *
 * **지금은 비어 있다.** 문구는 decisions 383행 ⑤로 정해졌고 designer가 design-v3 52.2에 확정본을 적은 뒤
 * 그 날짜(`YYYY-MM-DD`)를 첫 버전으로 넣는다. 비어 있는 동안 유효한 동의가 있을 수 없어, 자동 담기가 켜진 사람의 Safari 확장도
 * 늘 `consent_required`이고 동의 주소는 400 invalid_input이다(운영에서 Safari 자동 담기가 켜지지 않는다).
 * 첫 버전이 운영에 나가는 push는 PO3-04(처리방침)와 같은 push다(묶음 라 공통 사실 8).
 */

/** 받는(유효한) 쿠팡 위험 안내 문구 버전. */
export const AUTO_CART_CONSENT_VERSIONS: readonly string[] = [];

/** 확장이 보여 줄 문구 버전 (장보기 응답의 `autoCart.consentVersion`). 늘 받는 목록 안이고, 목록이 비어 있으면 null. */
export const AUTO_CART_CONSENT_VERSION: string | null = null;

/**
 * E2E 서버에서만 받는 시험 버전 (10.4, 몸 정보 동의의 BODY_CONSENT_E2E_VERSION과 같은 값·같은 막음).
 * 섞임 검사·확장 E2E가 첫 버전 전에도 동의 흐름을 지나게 한다. 받는 곳은 data/auto-cart.ts의 autoCartConsentVersions뿐이고,
 * 가짜 AI 대본과 같은 막음(Vercel 아님 + 오늘 고정 + E2E용 로컬 DB)일 때만이다. 날짜 모양이 아니라 실제 문구 버전과 겹치지 않는다.
 */
export const AUTO_CART_CONSENT_E2E_VERSION = "e2e-test";
