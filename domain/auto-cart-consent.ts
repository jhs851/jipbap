/**
 * 자동 담기 권한과 쿠팡 위험 안내 동의 (묶음 라 B3-49·B3-50, docs/api-v3.md 10.3·10.4). 순수 값과 함수만 둔다. 앱·확장도 import한다.
 *
 * 확장 토큰으로 장보기를 부르면 응답에 `autoCart`가 붙고, 자동 담기를 쓸 수 없는 사람에게는 품목의 채울 수량(`fillQuantity`)을
 * 주지 않는다. 앱(세션 쿠키)으로 부르면 `autoCart`가 Safari와 같은 규칙으로 붙지만(B3-54, 앱 웹뷰 "모두 담기"·저장 입구를 보일지),
 * 품목 값은 바뀌지 않는다(묶음 라 공통 사실 2 — 앱 장보기 안내 "n개 담으면 됩니다"가 이 값을 쓴다).
 *
 * 문구 버전 값은 domain/auto-cart-consent-versions.ts. 이 파일의 함수는 버전을 인자로 받는다(테스트가 목록을 넣어 본다).
 * 문구 버전을 바꾸는 순서는 AI 동의(domain/ai-consent.ts)와 같은 세 단계다(10.4).
 */
import {
  AUTO_CART_CONSENT_E2E_VERSION,
  AUTO_CART_CONSENT_VERSION,
  AUTO_CART_CONSENT_VERSIONS,
} from "./auto-cart-consent-versions.ts";
import type { ExtensionClient } from "./extension-client.ts";

/** 장보기를 부른 쪽: 앱(세션 쿠키) 또는 확장 토큰의 종류 (app/api/_shared/run-api.ts runExtensionApi의 caller). */
export type AutoCartCaller = "app" | ExtensionClient;

import type { ShoppingListView } from "./shopping-list-view.ts";

/** 쿠팡 위험 안내 문구의 받는 버전과 확장이 보여 줄 지금 버전(없으면 null). */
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

/** 확장이 보낸 동의 버전을 받는가 (받는 목록 안의 글자). */
export function isAcceptedAutoCartConsentVersion(
  versions: AutoCartConsentVersions,
  version: unknown,
): version is string {
  return typeof version === "string" && versions.accepted.includes(version);
}

/**
 * 장보기 응답의 자동 담기 상태 (10.3, 앱은 B3-54 12.1). 확장 토큰과 앱(세션 쿠키) 모두에 붙는다.
 * 이름의 Extension은 B3-49 때 확장에만 붙던 흔적이다(타입 이름을 바꾸면 앱·확장 import가 모두 바뀌어 그대로 둔다).
 */
export type ExtensionAutoCartView = {
  /**
   * on: 자동 담기를 쓸 수 있음(확장은 자동 담기 값이 응답에 있음). off: 권한 꺼짐.
   * consent_required: 켜졌지만 지금 문구의 위험 안내 동의가 없음 (Safari·앱만)
   */
  state: "on" | "off" | "consent_required";
  /**
   * 보여 줄 위험 안내 문구 버전. 문구가 아직 없으면 null. PC 토큰은 늘 null (PC는 동의를 묻지 않는다, 팀 기본값 5).
   * Safari·앱은 상태와 상관없이 지금 버전이다.
   */
  consentVersion: string | null;
};

/**
 * 그 요청(확장 토큰 또는 앱)에 줄 자동 담기 상태.
 * - 자동 담기가 꺼졌으면 off (모두 같음. PC 토큰은 지금 끌 때 지워지므로 실제로는 Safari·앱만 이 길을 지난다).
 * - Safari·앱은 받는 버전의 위험 안내 동의가 없으면 consent_required. 앱은 Safari와 같은 규칙이다(B3-54 1번).
 * - 그 밖에는 on.
 */
export function autoCartViewOf(input: {
  client: AutoCartCaller;
  autoCartEnabled: boolean;
  /** 지금 받는 버전의 동의가 있는가 (거두지 않았고 버전이 받는 목록 안) */
  hasCurrentConsent: boolean;
  /** 확장이 보여 줄 지금 문구 버전 (AutoCartConsentVersions.current) */
  currentVersion: string | null;
}): ExtensionAutoCartView {
  const asksConsent = input.client !== "pc";
  const consentVersion = asksConsent ? input.currentVersion : null;
  if (!input.autoCartEnabled) return { state: "off", consentVersion };
  if (asksConsent && !input.hasCurrentConsent) {
    return { state: "consent_required", consentVersion };
  }
  return { state: "on", consentVersion };
}

/**
 * 자동 담기 상태가 on이 아니면 모든 품목의 `coupangProduct.fillQuantity`를 null로 바꾼 장보기 (10.3).
 * 상품 주소·1개의 양(`unitAmount`)·필요량은 그대로 둔다 — 목록 보기·상품 저장·상품 열기에 필요하다(8장 ⑳).
 * on이면 받은 값을 그대로 돌려준다.
 */
export function withAutoCartValues(
  view: ShoppingListView,
  autoCart: ExtensionAutoCartView,
): ShoppingListView {
  if (autoCart.state === "on" || view.list === null) return view;
  return {
    ...view,
    list: {
      categories: view.list.categories.map((category) => ({
        ...category,
        items: category.items.map((item) =>
          item.coupangProduct === null
            ? item
            : {
                ...item,
                coupangProduct: { ...item.coupangProduct, fillQuantity: null },
              },
        ),
      })),
    },
  };
}
