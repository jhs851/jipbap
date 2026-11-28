/**
 * 환경 변수의 연결 주소로 `pg` 연결 풀을 만든다. DB에 접속하는 모든 코드가 이 함수를 거친다.
 *
 * - 주소의 물음표 뒤 옵션(sslmode 등)은 읽지 않는다. TLS 설정은 db/tls.ts가 정한다.
 *   서버 인증서를 항상 검증한다. E2E 테스트용 로컬 DB(127.0.0.1의 정해 둔 포트)만 TLS 없이 붙는다.
 * - 오류 문구에 주소와 비밀번호를 넣지 않는다. 변수 이름만 넣는다.
 */
import { Pool } from "pg";
import { readConnectionTarget } from "./connection-target.ts";
import { readTlsOptionsFor } from "./tls.ts";

/**
 * - DATABASE_URL: 트랜잭션 모드 풀러 (포트 6543). 앱이 쓴다.
 * - DATABASE_URL_SESSION: 세션 모드 풀러 (포트 5432). 마이그레이션과 시드가 쓴다.
 */
export type ConnectionEnvName = "DATABASE_URL" | "DATABASE_URL_SESSION";

const CONNECT_TIMEOUT_MS = 10_000;

export class ConnectionConfigError extends Error {
  override name = "ConnectionConfigError";
}

export function createPgPool(
  envName: ConnectionEnvName,
  options: { max: number },
): Pool {
  const target = readConnectionTarget(process.env[envName]);
  if (!target.ok && target.reason === "missing") {
    throw new ConnectionConfigError(
      `${envName} 값이 없습니다. .env.local에 넣어 주세요 (README의 "심바가 할 일" 3번).`,
    );
  }
  if (!target.ok) {
    throw new ConnectionConfigError(
      `${envName} 값이 연결 주소 모양이 아닙니다. postgresql:// 로 시작하는 주소를 통째로 복사했는지 확인해 주세요.`,
    );
  }

  const pool = new Pool({
    host: target.host,
    port: target.port,
    user: target.user,
    password: target.password,
    database: target.database,
    max: options.max,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    ssl: readTlsOptionsFor(target),
  });
  // 쉬고 있던 연결이 서버 쪽에서 끊겨도 프로세스가 죽지 않게 한다. 다음 질의에서 새로 연결한다.
  pool.on("error", () => {});
  return pool;
}
