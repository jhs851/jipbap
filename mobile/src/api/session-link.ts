/**
 * 앱 요청 함수(request-api)와 로그인(auth)을 잇는 곳 (docs/api-v3.md 1장, design-v3 31.7).
 *
 * - 세션 쿠키: 로그인 모듈이 `setSessionCookieSource`로 꺼내는 함수를 넣고, 요청 함수는 모든 요청에 `Cookie` 머리글로 싣는다.
 * - 로그인 끝남: 요청 함수가 401 `unauthenticated`를 받으면 `notifyUnauthenticated`로 알리고, 로그인 모듈이 로그인 화면으로 바꾼다.
 *
 * 요청 함수가 로그인 라이브러리를 직접 불러오지 않게 둘 사이를 이 작은 파일로 끊는다 (테스트도 라이브러리 없이 돈다).
 */

type CookieSource = () => Promise<string>;

let cookieSource: CookieSource = async () => "";
const listeners = new Set<() => void>();

export function setSessionCookieSource(source: CookieSource): void {
  cookieSource = source;
}

/** 지금 세션 쿠키. 없거나 읽지 못하면 빈 글자 */
export async function sessionCookie(): Promise<string> {
  try {
    return await cookieSource();
  } catch {
    return "";
  }
}

export function onUnauthenticated(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyUnauthenticated(): void {
  for (const listener of [...listeners]) listener();
}
