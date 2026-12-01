/**
 * 서버 로그아웃 (`POST /api/auth/sign-out`, 이 기기 세션만 끝난다). 결과와 상관없이 기기의 값은 지운다 (31.6:
 * 서버 로그아웃 요청이 실패해도 로그인 첫 화면으로 간다). 오래 기다리지 않게 쓰기 시간 제한을 건다.
 */
import { timeout } from "../theme/tokens";
import { authClient } from "./auth-client";

export async function signOutOnServer(): Promise<void> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout.write);
  try {
    await authClient.signOut({ fetchOptions: { signal: abort.signal } });
  } catch {
    // 기기 쪽 정리는 부르는 쪽이 한다
  } finally {
    clearTimeout(timer);
  }
}
