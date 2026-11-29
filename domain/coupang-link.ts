/**
 * 쿠팡 검색 링크 (B-16 6번, SPEC 5장-6). 링크 문자열만 만든다. 쿠팡에 요청을 보내지 않는다 (SPEC 5장 쿠팡 연동 제약).
 */

const COUPANG_SEARCH_URL = "https://www.coupang.com/np/search?q=";

/**
 * 검색어로 쿠팡 검색 주소를 만든다. 파라미터는 q 하나뿐이다.
 * 검색어가 비어 있으면 재료 이름으로 찾는다 (Q10: 검색어를 비우면 재료 이름이 검색어다).
 */
export function coupangSearchUrl(
  query: string,
  ingredientName: string,
): string {
  const text = query.trim() === "" ? ingredientName : query;
  return `${COUPANG_SEARCH_URL}${encodeURIComponent(text)}`;
}
