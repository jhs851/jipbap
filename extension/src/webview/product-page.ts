/**
 * 앱 웹뷰 주입의 주소 가드 (F3-46 3번, decisions 399행 Q-W3 B).
 *
 * 집밥 코드는 `injectedJavaScript`로 웹뷰의 **모든 메인 프레임 문서**(쿠팡 로그인·장바구니·결제 화면 포함)에 들어간다.
 * 생성 파일(build-inject.ts)은 이 식을 맨 앞에 그대로 적어, 주소가 쿠팡 상품 화면이 아니면 DOM·입력 칸·쿠키·저장소를 하나도
 * 읽지 않고, 아무것도 누르거나 채우지 않고, 메시지도 보내지 않고 끝난다. 이 식보다 앞에 도는 실행문은 없다.
 * 저장 주입 파일만 쿠팡 검색 화면(`SEARCH_PAGE_PATTERN`)도 지난다 — 거기서는 "쿠팡앱으로 보기" 덮개 X만 누르고 메시지는 보내지 않는다
 * (SB3-03 10번 2, docs/stack-v2.md E.15.18).
 */
export const PRODUCT_PAGE_PATTERN =
  /^https:\/\/www\.coupang\.com\/vp\/products\/\d+(?:[/?#]|$)/;

export function isCoupangProductPage(href: string): boolean {
  return PRODUCT_PAGE_PATTERN.test(href);
}

/** 쿠팡 검색 결과 화면 (저장 웹뷰가 처음 여는 곳, `coupangUrl`) */
export const SEARCH_PAGE_PATTERN =
  /^https:\/\/www\.coupang\.com\/np\/search(?:[/?#]|$)/;
