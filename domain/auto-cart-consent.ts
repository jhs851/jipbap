/**
 * 자동 담기 권한과 쿠팡 위험 안내 동의 (묶음 라 B3-49·B3-50, docs/api-v3.md 10.3·10.4). 순수 값과 함수만 둔다. 앱·확장도 import한다.
 *
 * 확장 토큰으로 장보기를 부르면 응답에 `autoCart`가 붙고, 자동 담기를 쓸 수 없는 사람에게는 품목의 채울 수량(`fillQuantity`)을
 * 주지 않는다. 앱(세션 쿠키)의 장보기는 바뀌지 않는다(묶음 라 공통 사실 2).
 *
 * 문구 버전을 바꾸는 순서는 AI 동의(domain/ai-consent.ts)와 같은 세 단계다(10.4).
 */
import type { ExtensionClient } from "./extension-client.ts";
import type { ShoppingListView } from "./shopping-list-view.ts";

/**
 * 받는(유효한) 쿠팡 위험 안내 문구 버전. **비어 있다**: 문구(D3-24 2번)가 정해지지 않았다.
 * 비어 있는 동안 유효한 동의는 있을 수 없어, 자동 담기가 켜진 사람의 Safari 확장도 늘 `consent_required`다
 * (운영에서 Safari 자동 담기가 켜지지 않는다). 첫 버전은 PO3-04(처리방침)와 같은 push에 넣는다(묶음 라 공통 사실 8, B3-50).
 */
export const AUTO_CART_CONSENT_VERSIONS: readonly string[] = [];

/** 확장이 보여 줄 문구의 버전. 늘 AUTO_CART_CONSENT_VERSIONS 안에 있다. 문구가 없으면 null. */
export const AUTO_CART_CONSENT_VERSION: string | null = null;

/**
 * 확장 토큰으로 부른 장보기 응답의 자동 담기 상태 (10.3).
 * 앱(세션 쿠키)으로 부르면 이 값이 응답에 없다.
 */
export type ExtensionAutoCartView = {
  /** on: 자동 담기 값이 응답에 있음. off: 권한 꺼짐. consent_required: 켜졌지만 지금 문구의 위험 안내 동의가 없음 (Safari만) */
  state: "on" | "off" | "consent_required";
  /** 확장이 보여 줄 위험 안내 문구 버전. 문구가 아직 없으면 null. PC 토큰은 늘 null (PC는 동의를 묻지 않는다, 팀 기본값 5) */
  consentVersion: string | null;
};

/**
 * 그 확장 토큰에 줄 자동 담기 상태.
 * - 자동 담기가 꺼졌으면 off (PC·Safari 같음. PC 토큰은 지금 끌 때 지워지므로 실제로는 Safari만 이 길을 지난다).
 * - Safari는 지금 버전의 위험 안내 동의가 없으면 consent_required.
 * - 그 밖에는 on.
 */
export function autoCartViewOf(input: {
  client: ExtensionClient;
  autoCartEnabled: boolean;
  hasCurrentConsent: boolean;
}): ExtensionAutoCartView {
  const consentVersion =
    input.client === "safari" ? AUTO_CART_CONSENT_VERSION : null;
  if (!input.autoCartEnabled) return { state: "off", consentVersion };
  if (input.client === "safari" && !input.hasCurrentConsent) {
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
