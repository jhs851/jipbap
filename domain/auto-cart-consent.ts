/**
 * 자동 담기 권한과 쿠팡 위험 안내 동의 (묶음 라 B3-49·B3-50·B3-54, docs/api-v3.md 10.3·10.4·12.1). 순수 값과 함수만 둔다. 앱도 import한다.
 *
 * 앱(세션 쿠키)이 장보기를 부르면 응답에 `autoCart`가 붙는다(B3-54, 앱 웹뷰 "모두 담기"·저장 입구를 보일지). 품목 값은 바뀌지 않는다
 * (묶음 라 공통 사실 2 — 앱 장보기 안내 "n개 담으면 됩니다"가 채울 수량을 쓴다).
 * PC·Safari 확장 토큰은 라-4(B3-53, decisions 390행 ②·394행 ①)로 없어졌다. 그래서 부른 쪽(caller)을 나누던 값과
 * 확장에게 채울 수량을 빼 주던 함수도 지웠다(api-v3 10.2).
 *
 * 문구 버전 값은 domain/auto-cart-consent-versions.ts. 이 파일의 함수는 버전을 인자로 받는다(테스트가 목록을 넣어 본다).
 * 문구 버전을 바꾸는 순서는 AI 동의(domain/ai-consent.ts)와 같은 세 단계다(10.4).
 */
import {
  AUTO_CART_CONSENT_E2E_VERSION,
  AUTO_CART_CONSENT_VERSION,
  AUTO_CART_CONSENT_VERSIONS,
} from "./auto-cart-consent-versions.ts";

/** 쿠팡 위험 안내 문구의 받는 버전과 앱이 보여 줄 지금 버전(없으면 null). */
export type AutoCartConsentVersions = {
  accepted: readonly string[];
  current: string | null;
};

/**
 * 받는 버전과 지금 버전. e2e가 참이면(E2E 서버, data/auto-cart.ts가 정함) 시험 버전 AUTO_CART_CONSENT_E2E_VERSION도 받고,
 * 지금 버전이 아직 없으면 시험 버전을 지금 버전으로 알린다. 운영·개발 서버(e2e 거짓)는 목록 그대로다.
 */
export function autoCartConsentVersionsOf(options: {
  e2e: boolean;
}): AutoCartConsentVersions {
  if (!options.e2e) {
    return {
      accepted: AUTO_CART_CONSENT_VERSIONS,
      current: AUTO_CART_CONSENT_VERSION,
    };
  }
  return {
    accepted: [...AUTO_CART_CONSENT_VERSIONS, AUTO_CART_CONSENT_E2E_VERSION],
    current: AUTO_CART_CONSENT_VERSION ?? AUTO_CART_CONSENT_E2E_VERSION,
  };
}

/** 앱이 보낸 동의 버전을 받는가 (받는 목록 안의 글자). */
export function isAcceptedAutoCartConsentVersion(
  versions: AutoCartConsentVersions,
  version: unknown,
): version is string {
  return typeof version === "string" && versions.accepted.includes(version);
}

/**
 * 장보기 응답의 자동 담기 상태 (10.3, 앱은 B3-54 12.1).
 * 이름의 Extension은 B3-49 때 확장에만 붙던 흔적이다(타입 이름을 바꾸면 앱 import가 모두 바뀌어 그대로 둔다).
 */
export type ExtensionAutoCartView = {
  /**
   * on: 자동 담기를 쓸 수 있음. off: 권한 꺼짐.
   * consent_required: 켜졌지만 지금 문구의 위험 안내 동의가 없음
   */
  state: "on" | "off" | "consent_required";
  /** 보여 줄 위험 안내 문구 버전. 문구가 아직 없으면 null. 상태와 상관없이 지금 버전이다. */
  consentVersion: string | null;
};

/**
 * 앱에 줄 자동 담기 상태 (B3-54 1번 — 옛 Safari 토큰과 같은 규칙이었다).
 * - 자동 담기가 꺼졌으면 off.
 * - 받는 버전의 위험 안내 동의가 없으면 consent_required.
 * - 그 밖에는 on.
 */
export function autoCartViewOf(input: {
  autoCartEnabled: boolean;
  /** 지금 받는 버전의 동의가 있는가 (거두지 않았고 버전이 받는 목록 안) */
  hasCurrentConsent: boolean;
  /** 보여 줄 지금 문구 버전 (AutoCartConsentVersions.current) */
  currentVersion: string | null;
}): ExtensionAutoCartView {
  const consentVersion = input.currentVersion;
  if (!input.autoCartEnabled) return { state: "off", consentVersion };
  if (!input.hasCurrentConsent) {
    return { state: "consent_required", consentVersion };
  }
  return { state: "on", consentVersion };
}
