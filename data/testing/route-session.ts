/**
 * 앱용 API 테스트가 요청에 자동으로 싣는 세션 쿠키 (v3 B3-09).
 *
 * setUpRouteTestDatabase가 테스트마다 승인된 계정의 쿠키를 여기에 둔다. app/api/_shared/testing/route-request.ts의
 * apiRequest·jsonRequest가 이 값을 cookie 머리글로 싣는다. 그래서 v2 앱용 API 테스트는 호출을 고치지 않고 로그인한 사용자로 돈다.
 * 이 파일은 아무것도 import하지 않는다 (app/ 아래 테스트 준비물이 불러도 db/를 끌어오지 않게).
 */

let current: string | null = null;

/** 요청에 실을 쿠키를 정한다. null이면 싣지 않는다 (세션 없는 요청). */
export function setRouteTestSessionCookie(cookie: string | null): void {
  current = cookie;
}

/** 지금 실을 쿠키. 없으면 null. */
export function routeTestSessionCookie(): string | null {
  return current;
}
