/**
 * 로그인 라이브러리 클라이언트 (Better Auth + Expo 플러그인, docs/api-v3.md 3.1, docs/v3-auth-design.md 1.4).
 * 주소는 앱 요청 함수와 같은 서버(`EXPO_PUBLIC_API_BASE_URL`)의 `/api/auth/*`다.
 * 세션 쿠키는 플러그인이 session-storage에 두고, 앱 요청 함수에는 session-link로 넘긴다.
 */
import { expoClient } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/client";
import { setSessionCookieSource } from "../api/session-link";
import { SESSION_STORAGE_PREFIX, sessionStorage } from "./session-storage";

export const authClient = createAuthClient({
  baseURL: process.env.EXPO_PUBLIC_API_BASE_URL,
  plugins: [
    expoClient({
      scheme: "jipbap",
      storagePrefix: SESSION_STORAGE_PREFIX,
      storage: sessionStorage,
    }),
  ],
});

setSessionCookieSource(async () => authClient.getCookie());
