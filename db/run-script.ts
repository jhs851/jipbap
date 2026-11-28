/**
 * db/의 실행 스크립트(마이그레이션, 시드, 확인)가 함께 쓰는 마무리 처리.
 * 실패하면 한 줄로 이유를 출력하고 종료 코드 1로 끝낸다. 연결 주소와 비밀번호는 출력하지 않는다.
 */
import { CaCertificateError } from "./tls.ts";

const TLS_ERROR_CODES = new Set([
  "SELF_SIGNED_CERT_IN_CHAIN",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "CERT_HAS_EXPIRED",
  "ERR_TLS_CERT_ALTNAME_INVALID",
]);

/** 오류를 사람이 읽을 한 줄로 바꾼다. `pg`의 오류 문구에는 비밀번호가 들어 있지 않다. */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) {
    return "알 수 없는 오류";
  }
  if (error instanceof CaCertificateError) {
    return error.message;
  }
  const code =
    "code" in error && typeof error.code === "string" ? error.code : null;
  // Drizzle은 DB 오류를 감싸서 던진다. 원래 오류(cause)의 문구가 실제 이유다.
  const cause = error.cause instanceof Error ? error.cause : null;
  const causeCode =
    cause !== null && "code" in cause && typeof cause.code === "string"
      ? cause.code
      : null;
  const anyCode = code ?? causeCode;
  const message = cause === null ? error.message : cause.message;
  const base = anyCode === null ? message : `${message} (${anyCode})`;
  if (anyCode !== null && TLS_ERROR_CODES.has(anyCode)) {
    return `${base}. 서버 인증서를 확인하지 못했습니다. db/certs/supabase-ca.crt 가 Supabase 대시보드에서 받은 파일이 맞는지 확인해 주세요.`;
  }
  return base;
}

export async function runScript(
  name: string,
  main: () => Promise<void>,
): Promise<void> {
  try {
    await main();
  } catch (error) {
    console.error(`[실패] ${name}: ${describeError(error)}`);
    process.exitCode = 1;
  }
}
