/**
 * 이메일 로그인 (`POST /api/auth/sign-in/email`, docs/api-v3.md 2·3.1장)의 결과를 화면이 쓰는 종류로 나눈다 (31.4 결과 문구 표).
 * - 401 `INVALID_EMAIL_OR_PASSWORD` → 틀림, `TEMPORARY_PASSWORD_EXPIRED`(또는 우리 이름) → 임시 비밀번호 기한 지남
 * - 429 → 너무 많음 (`X-Retry-After` 초)
 * - 응답이 없음(네트워크 오류) → 서버에 닿지 못함. 틀림과 같은 문구가 아니다 (F3-01 3번)
 * - 그 밖(5xx, 20초, 모르는 응답) → 실패
 */
import { timeout } from "../theme/tokens";
import { authClient } from "./auth-client";
import type { EmailSignInResult } from "./auth-context";

export async function signInEmail(
  email: string,
  password: string,
): Promise<EmailSignInResult> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout.write);
  let retryAfter: string | null = null;
  try {
    const { error } = await authClient.signIn.email(
      { email: email.trim(), password },
      {
        signal: abort.signal,
        onResponse: (context) => {
          retryAfter = context.response.headers.get("X-Retry-After");
        },
      },
    );
    if (error === null) return { kind: "success" };
    return classify(error.status, error.code, retryAfter);
  } catch {
    return abort.signal.aborted ? { kind: "failed" } : { kind: "offline" };
  } finally {
    clearTimeout(timer);
  }
}

export function classify(
  status: number,
  code: string | undefined,
  retryAfter: string | null,
): EmailSignInResult {
  if (status === 0) return { kind: "offline" };
  if (status === 429) {
    const seconds = retryAfter === null ? Number.NaN : Number(retryAfter);
    return {
      kind: "too-many",
      retryAfterSeconds:
        Number.isFinite(seconds) && seconds > 0 ? seconds : null,
    };
  }
  if (status === 401) {
    if (code === "INVALID_EMAIL_OR_PASSWORD") return { kind: "invalid" };
    if (
      code === "TEMPORARY_PASSWORD_EXPIRED" ||
      code === "temporary_password_expired"
    ) {
      return { kind: "temporary-expired" };
    }
  }
  return { kind: "failed" };
}
