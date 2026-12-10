/**
 * 앱의 쿠팡 위험 안내 동의 문구와 버전 (F3-49, design-v3 54.3 = 52.2 확정 문구 그대로, 문구 버전 2026-12-09, 54.3-1).
 *
 * **문구와 버전은 짝이다.** 아래 글에서 글자 하나라도 바꾸면(띄어쓰기·문장부호 포함) 버전을 새 날짜로 올리고,
 * 서버의 받는 목록(domain/auto-cart-consent-versions.ts)에 먼저 더한다 (api-v3 10.4).
 * 서버 값을 import하지 않는다: 앱은 "자기가 보여 준 문구의 버전"을 보낸다 (52.2 "문구 버전의 뜻").
 * 글은 브랜치 v3/f3-38-safari의 Safari 확장 문구(extension/src/content/auto-cart-consent-text.ts)와 같다 —
 * 14/15에서 Safari로 같은 버전에 동의한 사람은 다시 묻지 않는다(F3-49 2번).
 */

/** 이 앱에 든 위험 안내 문구의 버전 */
export const AUTO_CART_CONSENT_TEXT_VERSION = "2026-12-09";

/** 글 조각. strong이면 600 (52.2 2번 항목의 둘째 문장) */
export type ConsentTextPiece = { text: string; strong?: boolean };

export const AUTO_CART_CONSENT_TEXT = {
  title: "쿠팡 자동 담기 안내",
  intro: "자동 담기를 처음 쓰기 전에 아래 내용을 읽어 주세요.",
  items: [
    [
      {
        text: '자동 담기는 내 쿠팡 계정으로 상품 화면을 열고, 수량을 채우고, "장바구니 담기"를 대신 누릅니다.',
      },
    ],
    [
      {
        text: "쿠팡 이용약관은 허락 없이 자동화된 수단으로 쿠팡을 이용하는 것을 금지하는 것으로 알려져 있습니다. ",
      },
      {
        text: "자동 담기를 쓰면 쿠팡이 내 쿠팡 계정의 이용을 제한하거나 정지할 수 있습니다.",
        strong: true,
      },
      { text: " 집밥은 쿠팡의 허락을 받지 않았습니다." },
    ],
    [
      {
        text: "쿠팡 화면이 바뀌거나 예상과 다르게 움직이면 다른 상품이나 다른 수량이 담길 수 있습니다. 담은 뒤에는 장바구니에서 꼭 확인해 주세요.",
      },
    ],
    [
      {
        text: "결제는 하지 않습니다. 장바구니를 확인하고 결제하는 것은 내가 합니다.",
      },
    ],
  ] satisfies ConsentTextPiece[][],
  note: "동의하지 않아도 목록 보기, 상품 저장, 상품 열기는 그대로 쓸 수 있습니다.",
  agree: "위험을 알고 동의",
  agreeing: "동의하는 중…",
  decline: "동의하지 않음",
} as const;

/** 앱에 든 문구가 옛것일 때 (52.2, 2026-12-10 고친 본문, 54.3) */
export const AUTO_CART_UPDATE_APP_TEXT = {
  title: "앱을 업데이트해 주세요",
  body: "쿠팡 자동 담기 안내가 바뀌어 이 버전의 앱으로는 동의할 수 없습니다. 집밥 앱을 최신 버전으로 업데이트한 뒤 다시 해 주세요. 목록 보기, 상품 저장, 상품 열기는 지금처럼 쓸 수 있습니다.",
  close: "닫기",
} as const;

/** 동의 시트 안 실패 줄 (54.3 실패 표. 시트를 닫지 않는 것만) */
export const AUTO_CART_CONSENT_ERROR_TEXT = {
  unreachable:
    "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.",
  failed: "동의를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
} as const;

/** 앱에 든 버전 < 서버 버전이면 옛 문구다 (날짜 글자라 글자 순서로 비교, 52.2) */
export function isConsentTextOutdated(
  serverVersion: string,
  textVersion: string = AUTO_CART_CONSENT_TEXT_VERSION,
): boolean {
  return textVersion < serverVersion;
}
