/**
 * 앱용 API 테스트가 route.ts에 넘길 요청과 주소 값 (docs/api-v2.md 7.1). 서버를 띄우지 않는다.
 *
 * v3 B3-09: setUpRouteTestDatabase가 만든 승인된 계정의 세션 쿠키를 저절로 싣는다 (data/testing/route-session.ts).
 * 머리글에 cookie를 직접 넘기면 그 값이 이긴다 (다른 사용자로 부르기, 빈 값 ""이면 세션 없는 요청).
 */
import { routeTestSessionCookie } from "../../../../data/testing/route-session.ts";

const ORIGIN = "http://localhost";

/**
 * 자동 세션 쿠키를 넣은 머리글. 넘긴 머리글에 cookie가 있으면 그대로 둔다.
 * new Request를 직접 만드는 테스트(틀린 Content-Type 등)도 이것으로 머리글을 감싼다.
 */
export function withTestSession(
  headers: Record<string, string>,
): Record<string, string> {
  const cookie = routeTestSessionCookie();
  const hasCookie = Object.keys(headers).some(
    (name) => name.toLowerCase() === "cookie",
  );
  if (cookie === null || hasCookie) return headers;
  return { cookie, ...headers };
}

/** 본문 없는 요청 (GET, DELETE). */
export function apiRequest(
  method: "GET" | "DELETE",
  path: string,
  headers: Record<string, string> = {},
): Request {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: withTestSession(headers),
  });
}

/** 앱이 보내는 쓰기 요청: Content-Type: application/json과 JSON 본문 (2.4). */
export function jsonRequest(
  method: "POST" | "PUT",
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: withTestSession({
      "Content-Type": "application/json",
      ...headers,
    }),
    body: JSON.stringify(body),
  });
}

/** Route Handler의 두 번째 인자 ({ params }). Next.js처럼 Promise로 감싼다. */
export function routeParams<Params extends Record<string, string>>(
  params: Params,
): { params: Promise<Params> } {
  return { params: Promise.resolve(params) };
}
