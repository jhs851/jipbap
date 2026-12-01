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

export function appOriginPlugin(): BetterAuthPlugin {
  return {
    id: "jipbap-app-origin",
    async onRequest(request) {
      if (request.headers.get("origin")) return;
      const expoOrigin = request.headers.get(EXPO_ORIGIN_HEADER);
      if (!expoOrigin) return;
      // Request의 머리글은 고칠 수 없는 경우가 있어(가드된 Headers) 새 Request로 만든다
      const headers = new Headers(request.headers);
      headers.set("origin", expoOrigin);
      return { request: new Request(request, { headers }) };
    },
  };
}
