/**
 * 앱(Expo)의 요청이 Better Auth의 출처 검사를 지나게 하는 작은 서버 플러그인 (2026-12-01, fe가 찾은 빈틈).
 *
 * 쿠키가 실린 POST(로그아웃, 비밀번호 바꾸기 등)는 Origin 머리글이 믿을 출처여야 한다. 앱은 브라우저가 아니라 Origin을
 * 싣지 않고, @better-auth/expo 클라이언트가 대신 `expo-origin: jipbap://`를 싣는다. 이 플러그인이 그 값을 Origin으로 옮기고,
 * createAuth가 jipbap://를 믿을 출처(trustedOrigins)로 둔다.
 *
 * @better-auth/expo의 서버 플러그인 `expo()`(1.7.29, node_modules/@better-auth/expo/dist/index.js의 onRequest)에서
 * 이 부분만 옮겼다. 나머지(SSO·소셜 리디렉션 콜백에 쿠키 붙이기, 인가 주소 중계)는 앱이 네이티브 ID 토큰으로만 로그인해
 * 쓰지 않으므로 가져오지 않는다. 그 패키지를 루트 의존성으로 더하지 않으려는 것이다 (앱 쪽 패키지라 expo-* peer가 딸려 온다).
 *
 * 브라우저가 이미 Origin을 실었으면 건드리지 않는다. 다른 사이트가 expo-origin을 붙여 Origin을 바꿀 수 없다.
 */
import type { BetterAuthPlugin } from "better-auth";

export const EXPO_ORIGIN_HEADER = "expo-origin";

/**
 * Origin만 바꾼 새 요청. 들어온 요청 객체를 고치지 않는다.
 *
 * `new Request(request, …)`로 만들면 안 된다 (f7a6213의 버그): Next 서버가 넘기는 요청 객체는 이 런타임의 Request로
 * 알아보지 못해 문자열 "[object Request]"로 바뀌고, "Failed to parse URL"로 500이 된다. vitest는 진짜 Next 요청을
 * 거치지 않아 놓쳤다. 그래서 주소(문자열)·방법·머리글·본문을 하나씩 옮긴다. 본문은 스트림 그대로 넘긴다 (duplex: half).
 * 실제 서버 확인: scripts/auth-smoke/check.ts.
 */
export function withOrigin(request: Request, origin: string): Request {
  const headers = new Headers(request.headers);
  headers.set("origin", origin);
  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const init: RequestInit & { duplex?: "half" } = {
    method: request.method,
    headers,
    signal: request.signal,
    ...(hasBody ? { body: request.body, duplex: "half" } : {}),
  };
  return new Request(request.url, init);
}

export function appOriginPlugin(): BetterAuthPlugin {
  return {
    id: "jipbap-app-origin",
    async onRequest(request) {
      if (request.headers.get("origin")) return;
      const expoOrigin = request.headers.get(EXPO_ORIGIN_HEADER);
      if (!expoOrigin) return;
      return { request: withOrigin(request, expoOrigin) };
    },
  };
}
