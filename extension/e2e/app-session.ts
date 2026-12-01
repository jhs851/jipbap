import { E2E_ACCOUNT } from "../../db/e2e/account.ts";
import { API_BASE_URL } from "./extension-test.ts";

/**
 * 확장 E2E가 앱처럼 서버를 부를 때의 세션 (api-v3 1장·4.4). 계정 서버는 세션 없는 앱 요청을 401로 돌려준다.
 * E2E 고정 계정으로 이메일 로그인한 쿠키를 싣는다. 테스트마다 DB를 초기화하면 세션이 끝나므로 401이면 다시 로그인해 한 번 더 부른다.
 */

/** 앱과 같은 길: expo-origin을 싣는다 (data/auth-app-origin.ts) */
const APP_ORIGIN = { "expo-origin": "jipbap://" } as const;

let cookie: string | null = null;

async function signIn(): Promise<string> {
  const { email, password } = E2E_ACCOUNT;
  const response = await fetch(`${API_BASE_URL}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...APP_ORIGIN },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) {
    throw new Error(`E2E 계정 로그인 실패: ${response.status}`);
  }
  return response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
}

/** 앱 세션을 실어 서버 주소(path)를 부른다 */
export async function appFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const send = (session: string) =>
    fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        ...(init.headers as Record<string, string> | undefined),
        ...APP_ORIGIN,
        Cookie: session,
      },
    });
  if (cookie !== null) {
    const response = await send(cookie);
    if (response.status !== 401) return response;
  }
  cookie = await signIn();
  return send(cookie);
}
