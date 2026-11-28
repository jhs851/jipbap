/**
 * E2E 테스트용 로컬 DB의 주소 (T10, 심바 결정 2026-11-29). 순수한 값과 함수만 둔다.
 *
 * E2E용 DB는 이 PC 안에서만 도는 PGlite 서버다 (db/e2e/local-server.ts). 주소는 여기 적힌 값 하나로 고정이다.
 * 환경 변수로 바꿀 수 없다. 그래서 E2E의 준비·초기화 명령은 Supabase의 DB(개발용, 운영용)에 닿을 길이 없다.
 */

/** 이 PC 안에서만 닿는 주소 (루프백). */
export const LOCAL_E2E_HOST = "127.0.0.1";
/** 다른 프로그램과 겹칠 일이 적은 포트. Postgres 기본 포트(5432)와 Supabase 풀러 포트(6543)를 피했다. */
export const LOCAL_E2E_PORT = 54329;
export const LOCAL_E2E_USER = "e2e";
export const LOCAL_E2E_DATABASE = "postgres";

/** 앱에 DATABASE_URL로 넘기는 주소. 비밀번호가 없다 (로컬 서버는 인증을 하지 않는다). */
export const LOCAL_E2E_DATABASE_URL = `postgresql://${LOCAL_E2E_USER}@${LOCAL_E2E_HOST}:${LOCAL_E2E_PORT}/${LOCAL_E2E_DATABASE}`;

const VERCEL_MARKERS = ["VERCEL", "VERCEL_ENV", "VERCEL_URL"] as const;

type Env = Record<string, string | undefined>;

export function isRunningOnVercel(env: Env): boolean {
  return VERCEL_MARKERS.some((name) => (env[name] ?? "").trim() !== "");
}

/**
 * 그 접속 대상이 E2E용 로컬 DB인지. 호스트가 글자 그대로 "127.0.0.1"이고 포트가 정해 둔 값일 때만 참이다.
 * "localhost" 같은 이름은 받지 않는다 (이름은 다른 주소로 풀릴 수 있다). Vercel에서는 항상 거짓이다.
 */
export function isLocalE2eTarget(
  target: { host: string; port: number },
  env: Env,
): boolean {
  return (
    !isRunningOnVercel(env) &&
    target.host === LOCAL_E2E_HOST &&
    target.port === LOCAL_E2E_PORT
  );
}
