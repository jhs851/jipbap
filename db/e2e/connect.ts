/**
 * E2E 테스트용 로컬 DB에 접속한다. 준비 함수와 초기화 명령이 쓴다.
 *
 * 접속 대상은 db/e2e/local-target.ts에 적힌 주소 하나다. 환경 변수를 읽지 않는다.
 * 그래서 이 함수로는 Supabase의 DB(개발용, 운영용)에 접속할 수 없다.
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { AppDatabase } from "../client.ts";
import * as schema from "../schema.ts";
import {
  isRunningOnVercel,
  LOCAL_E2E_DATABASE,
  LOCAL_E2E_HOST,
  LOCAL_E2E_PORT,
  LOCAL_E2E_USER,
} from "./local-target.ts";

const CONNECT_TIMEOUT_MS = 5_000;

export class LocalE2eDatabaseError extends Error {
  override name = "LocalE2eDatabaseError";
}

export function connectE2e(): { db: AppDatabase; close: () => Promise<void> } {
  if (isRunningOnVercel(process.env)) {
    throw new LocalE2eDatabaseError(
      "Vercel에서는 E2E용 DB 명령을 실행하지 않습니다. 이 명령은 PC에서만 씁니다.",
    );
  }
  const pool = new Pool({
    host: LOCAL_E2E_HOST,
    port: LOCAL_E2E_PORT,
    user: LOCAL_E2E_USER,
    database: LOCAL_E2E_DATABASE,
    max: 1,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    // 이 PC 안의 로컬 서버다. TLS를 하지 않는다 (db/tls.ts의 예외와 같은 대상).
    ssl: false,
  });
  pool.on("error", () => {});
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

/** 로컬 서버가 떠 있지 않을 때의 오류를 무엇을 해야 하는지 알려 주는 문구로 바꾼다. */
export function explainConnectionError(error: unknown): unknown {
  const cause = error instanceof Error ? (error.cause ?? error) : error;
  const code =
    typeof cause === "object" && cause !== null && "code" in cause
      ? cause.code
      : null;
  if (code !== "ECONNREFUSED") return error;
  return new LocalE2eDatabaseError(
    `E2E용 로컬 DB(${LOCAL_E2E_HOST}:${LOCAL_E2E_PORT})에 접속하지 못했습니다. 서버가 떠 있지 않습니다. ` +
      "쿠팡 확장 E2E(pnpm --filter extension e2e)는 스스로 띄웁니다. 앱 Maestro처럼 따로 띄우려면 다른 터미널에서 pnpm e2e:db를 실행해 두세요.",
  );
}
