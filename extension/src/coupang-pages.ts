/**
 * 쿠팡 주소로 화면 종류를 가른다. 쿠팡 화면의 내용은 읽지 않고 주소만 본다 (Q-EXT4, docs/stack-v2.md 쿠팡 확장 절 E.4).
 */

/**
 * 목록을 붙이지 않는 화면(결제·주문서·로그인·회원 정보)의 주소 앞부분 (design-v2 20.1).
 * **아직 비어 있다.** 쿠팡 화면이 조사 도구로는 403이라 주소를 모른다. 심바 PC에서 확인한 뒤 채운다 (design-v2 20.12 1번).
 * 경로 앞부분(예: "/np/checkout")이나 다른 호스트(예: "https://login.coupang.com/")를 적는다.
 */
export const HIDDEN_PAGE_PREFIXES: readonly string[] = [];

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
