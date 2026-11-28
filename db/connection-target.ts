/**
 * 환경 변수에 든 Postgres 연결 주소를 읽어 접속에 필요한 값으로 나눈다.
 * 순수 함수다. DB에 접속하지 않고, 받은 값을 어디에도 출력하지 않는다.
 *
 * 주소의 물음표 뒤 옵션(sslmode 등)은 일부러 읽지 않는다.
 * TLS 설정은 접속하는 쪽 코드가 한 곳에서 정한다 (db/check-connection.ts).
 */
export type ConnectionTarget =
  | {
      ok: true;
      host: string;
      port: number;
      user: string;
      password: string;
      database: string;
    }
  | { ok: false; reason: "missing" | "invalid" };

const DEFAULT_PORT = 5432;
const DEFAULT_DATABASE = "postgres";

export function readConnectionTarget(
  value: string | undefined,
): ConnectionTarget {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "") {
    return { ok: false, reason: "missing" };
  }

  if (!URL.canParse(trimmed)) {
    return { ok: false, reason: "invalid" };
  }

  const url = new URL(trimmed);
  const isPostgres =
    url.protocol === "postgres:" || url.protocol === "postgresql:";
  if (!isPostgres || url.hostname === "" || url.username === "") {
    return { ok: false, reason: "invalid" };
  }

  return {
    ok: true,
    host: url.hostname,
    port: url.port === "" ? DEFAULT_PORT : Number(url.port),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database:
      url.pathname.length > 1
        ? decodeURIComponent(url.pathname.slice(1))
        : DEFAULT_DATABASE,
  };
}
