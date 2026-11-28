/**
 * DB 접속의 TLS 설정. 접속하는 모든 코드(앱, 마이그레이션, 시드, 연결 확인)가 이 함수 하나를 쓴다.
 *
 * 암호화만 하지 않고 서버 인증서까지 검증한다 (심바 결정 2026-11-28).
 * Supabase 풀러의 인증서는 Supabase 자체 인증 기관(CA)이 서명해서 Node.js의 기본 목록으로는
 * 검증되지 않는다. 그래서 대시보드에서 받은 CA 인증서 파일을 저장소에 두고 여기서 읽는다.
 * CA 인증서는 누구에게나 공개된 파일이고 비밀 값이 아니다.
 *
 * 검증을 끄는 옵션은 없다. 파일이 없거나 잘못됐으면 접속하지 않고 실패한다.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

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
 * 인증서 파일을 읽어 `pg`에 넘길 TLS 설정을 만든다.
 * @param certificatePath 기본값은 실행 위치(저장소 맨 위) 기준의 CA_CERTIFICATE_PATH. 테스트에서만 바꾼다.
 */
export function readTlsOptions(
  certificatePath: string = resolve(process.cwd(), CA_CERTIFICATE_PATH),
): TlsOptions {
  if (!existsSync(certificatePath)) {
    throw new CaCertificateError(
      `Supabase 인증서 파일이 없습니다 (${CA_CERTIFICATE_PATH}). ` +
        "Supabase 대시보드의 Project Settings > Database > SSL Configuration에서 인증서를 내려받아 " +
        `저장소의 ${CA_CERTIFICATE_PATH} 에 이 이름으로 두세요 (README의 "심바가 할 일" 4번). ` +
        "인증서는 비밀 값이 아니어서 커밋해도 됩니다. 검증을 끄고 접속하는 방법은 두지 않았습니다.",
    );
  }

  const ca = readFileSync(certificatePath, "utf8");
  if (!ca.includes("-----BEGIN CERTIFICATE-----")) {
    throw new CaCertificateError(
      `${CA_CERTIFICATE_PATH} 가 인증서 파일 모양이 아닙니다 ("-----BEGIN CERTIFICATE-----"로 시작하는 줄이 없습니다). ` +
        "Supabase 대시보드의 Project Settings > Database > SSL Configuration에서 다시 내려받아 덮어써 주세요.",
    );
  }

  return { ca, rejectUnauthorized: true };
}
