/**
 * DB 접속의 TLS 설정. 접속하는 모든 코드(앱, 마이그레이션, 시드, 연결 확인)가 이 함수 하나를 쓴다.
 *
 * 암호화만 하지 않고 서버 인증서까지 검증한다 (심바 결정 2026-11-28).
 * Supabase 풀러의 인증서는 Supabase 자체 인증 기관(CA)이 서명해서 Node.js의 기본 목록으로는
 * 검증되지 않는다. 그래서 대시보드에서 받은 CA 인증서 파일을 저장소에 두고 여기서 읽는다.
 * CA 인증서는 누구에게나 공개된 파일이고 비밀 값이 아니다.
 *
 * 검증을 끄는 옵션은 없다. 파일이 없거나 잘못됐으면 접속하지 않고 실패한다.
 *
 * 예외는 하나다. E2E 테스트용 로컬 DB(이 PC 안의 127.0.0.1, 정해 둔 포트)에는 TLS 없이 접속한다 (readTlsOptionsFor).
 * PC 밖으로 나가지 않는 연결이고 그 서버는 TLS를 하지 않는다. 주소가 글자 그대로 그 값일 때만 걸리므로
 * Supabase 주소(개발용, 운영용)에는 걸릴 수 없고, Vercel에서는 그 주소여도 걸리지 않는다.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isLocalE2eTarget } from "./e2e/local-target.ts";

/** 저장소 맨 위 폴더 기준의 인증서 경로. README의 "심바가 할 일" 4번과 같은 값이다. */
export const CA_CERTIFICATE_PATH = "db/certs/supabase-ca.crt";

export type TlsOptions = {
  /** 믿을 인증 기관(CA)의 인증서. PEM 글자 그대로. */
  ca: string;
  /** 서버 인증서를 검증하지 못하면 접속을 거절한다. 항상 true다. */
  rejectUnauthorized: true;
};

export class CaCertificateError extends Error {
  override name = "CaCertificateError";
}

/**
 * 저장소의 인증서 파일을 읽는다. 파일이 없으면 null.
 *
 * 경로를 변수로 받지 않고 글자 그대로 적는다. `next build`(Turbopack)가 이 호출을 보고
 * 인증서 파일 하나만 서버 함수 묶음에 넣는다 (Vercel에서 읽히게 하려는 것). 경로를 변수로 두면
 * 빌드가 어떤 파일을 읽을지 몰라 저장소 전체를 묶음에 넣고 경고를 낸다 (B-19 준비, 2026-11-29).
 * 실행 위치(process.cwd())는 로컬에서는 저장소 맨 위, Vercel에서는 함수 묶음의 맨 위다.
 */
function readCaCertificateFile(): string | null {
  try {
    return readFileSync(
      join(process.cwd(), "db", "certs", "supabase-ca.crt"),
      "utf8",
    );
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

/**
 * 인증서 파일 내용을 `pg`에 넘길 TLS 설정으로 바꾼다. 파일을 읽지 않는 순수 함수다.
 * @param ca 인증서 파일 내용. 파일이 없으면 null.
 */
export function toTlsOptions(ca: string | null): TlsOptions {
  if (ca === null) {
    throw new CaCertificateError(
      `Supabase 인증서 파일이 없습니다 (${CA_CERTIFICATE_PATH}). ` +
        "Supabase 대시보드의 Project Settings > Database > SSL Configuration에서 인증서를 내려받아 " +
        `저장소의 ${CA_CERTIFICATE_PATH} 에 이 이름으로 두세요 (README의 "심바가 할 일" 4번). ` +
        "인증서는 비밀 값이 아니어서 커밋해도 됩니다. 검증을 끄고 접속하는 방법은 두지 않았습니다.",
    );
  }
  if (!ca.includes("-----BEGIN CERTIFICATE-----")) {
    throw new CaCertificateError(
      `${CA_CERTIFICATE_PATH} 가 인증서 파일 모양이 아닙니다 ("-----BEGIN CERTIFICATE-----"로 시작하는 줄이 없습니다). ` +
        "Supabase 대시보드의 Project Settings > Database > SSL Configuration에서 다시 내려받아 덮어써 주세요.",
    );
  }
  return { ca, rejectUnauthorized: true };
}

/** 저장소의 인증서 파일(CA_CERTIFICATE_PATH)을 읽어 `pg`에 넘길 TLS 설정을 만든다. */
export function readTlsOptions(): TlsOptions {
  return toTlsOptions(readCaCertificateFile());
}

/**
 * 접속 대상에 맞는 TLS 설정. E2E 테스트용 로컬 DB면 false(TLS 없음), 그 밖의 모든 대상은 인증서 검증이다.
 * `pg`의 ssl 옵션에 그대로 넘긴다.
 */
export function readTlsOptionsFor(
  target: { host: string; port: number },
  env: Record<string, string | undefined> = process.env,
): TlsOptions | false {
  return isLocalE2eTarget(target, env) ? false : readTlsOptions();
}
