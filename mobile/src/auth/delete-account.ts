/**
 * 계정 지우기 (`POST /api/auth/delete-user`, api-v3 3.1, design-v3 31.10 3·4번): 신청 취소와 설정의 계정 삭제가 함께 쓴다.
 * 본인 확인은 비밀번호(이메일만 있는 계정) 또는 10분 안의 다시 로그인(Apple·Google)이다 (설계 6장).
 * - 비밀번호 틀림: 라이브러리 `INVALID_PASSWORD` (api-v3 2장 표에 be가 더할 이름, 31.13)
 * - 403 `reauthentication_required`(또는 라이브러리의 세션 오래됨): 본인 확인이 끝나지 않음
 */
import { timeout } from "../theme/tokens";
import { authClient } from "./auth-client";

export type DeleteAccountResult =
  | "success"
  | "wrong-password"
  | "reauth-required"
  | "offline"
  | "failed";

export async function deleteAccount(
  password?: string,
): Promise<DeleteAccountResult> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout.write);
  try {
    const { error } = await authClient.deleteUser(
      password === undefined ? {} : { password },
      { signal: abort.signal },
    );
    if (error === null) return "success";
    if (error.status === 0) return "offline";
    if (error.code === "INVALID_PASSWORD") return "wrong-password";
    if (error.status === 403) return "reauth-required";
    return "failed";
  } catch {
    return abort.signal.aborted ? "failed" : "offline";
  } finally {
    clearTimeout(timer);
  }
}
