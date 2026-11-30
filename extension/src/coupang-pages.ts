/**
 * 쿠팡 주소로 화면 종류를 가른다. 쿠팡 화면의 내용은 읽지 않고 주소만 본다 (Q-EXT4, docs/stack-v2.md 쿠팡 확장 절 E.4).
 */

/**
 * 목록을 붙이지 않는 화면(결제·주문서·로그인·회원 정보)의 주소 앞부분 (design-v2 20.1).
 * 2026-11-30 심바 PC에서 받은 주소: 로그인 `https://login.coupang.com/login/login.pang`,
 * 결제 `https://checkout.coupang.com/cart/checkout/{번호}`. 둘 다 콘텐츠 스크립트 matches(www·cart)에 들지 않아 원래 붙지 않지만,
 * matches를 넓힐 때를 대비해 여기에도 적어 둔다. 장바구니(`https://cart.coupang.com/cartView.pang`)는 숨기지 않는다 (20.1).
 * 경로 앞부분(예: "/np/checkout")이나 다른 호스트의 주소 앞부분을 적는다.
 */
export const HIDDEN_PAGE_PREFIXES: readonly string[] = [
  "https://login.coupang.com/",
  "https://checkout.coupang.com/",
];

export function isHiddenPage(href: string): boolean {
  const url = new URL(href);
  return HIDDEN_PAGE_PREFIXES.some((prefix) =>
    prefix.startsWith("/")
      ? url.pathname.startsWith(prefix)
      : url.href.startsWith(prefix),
  );
}

/** 쿠팡 상품 화면인가 (design-v2 20.6: 탭 주소가 `/vp/products/`로 시작). */
export function isProductPage(href: string): boolean {
  const url = new URL(href);
  return (
    url.origin === "https://www.coupang.com" &&
    url.pathname.startsWith("/vp/products/")
  );
}
