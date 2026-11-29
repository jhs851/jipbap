/**
 * 앱용 API 테스트가 route.ts에 넘길 요청과 주소 값 (docs/api-v2.md 7.1). 서버를 띄우지 않는다.
 */

const ORIGIN = "http://localhost";

/** 본문 없는 요청 (GET, DELETE). */
export function apiRequest(
  method: "GET" | "DELETE",
  path: string,
  headers: Record<string, string> = {},
): Request {
  return new Request(`${ORIGIN}${path}`, { method, headers });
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
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

/** Route Handler의 두 번째 인자 ({ params }). Next.js처럼 Promise로 감싼다. */
export function routeParams<Params extends Record<string, string>>(
  params: Params,
): { params: Promise<Params> } {
  return { params: Promise.resolve(params) };
}
