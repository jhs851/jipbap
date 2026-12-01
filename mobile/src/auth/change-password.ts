/**
 * 비밀번호 바꾸기 (`POST /api/auth/change-password`, api-v3 3.1): 임시 비밀번호 상태를 푸는 유일한 길 (31.8).
 * revokeOtherSessions로 다른 기기의 로그인은 끝난다.
 * - 지금(임시) 비밀번호 틀림: 라이브러리 `INVALID_PASSWORD` (api-v3 2장 표에 be가 더할 이름, 31.13)
 * - 401: 세션이 끊김(기한 지남 등) → 로그인 첫 화면
 */
import { timeout } from "../theme/tokens";
import { authClient } from "./auth-client";

export type ChangePasswordResult =
  | "success"
  | "wrong-current"
  | "unauthenticated"
  | "offline"
  | "failed";

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<ChangePasswordResult> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout.write);
  try {
    const { error } = await authClient.changePassword(
      { currentPassword, newPassword, revokeOtherSessions: true },
      { signal: abort.signal },
    );
    if (error === null) return "success";
    if (error.status === 0) return "offline";
    if (error.code === "INVALID_PASSWORD") return "wrong-current";
    if (error.status === 401) return "unauthenticated";
    return "failed";
  } catch {
    return abort.signal.aborted ? "failed" : "offline";
  } finally {
    clearTimeout(timer);
  }
}
