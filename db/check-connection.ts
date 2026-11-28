/**
 * DB 연결 확인 (B-01 5번). `pnpm db:check`로 실행한다.
 *
 * .env.local의 연결 주소 두 개로 각각 접속해 질의 하나를 보내고 성공/실패를 출력한다.
 * 연결 주소와 비밀번호는 출력하지 않는다. 호스트와 포트만 보여 준다.
 * 서버 인증서를 검증하며 접속한다 (db/tls.ts). 인증서 파일이 없으면 접속하지 않고 실패한다.
 */
import { Client } from "pg";
import { readConnectionTarget } from "./connection-target.ts";
import { describeError } from "./run-script.ts";
import { readTlsOptions, type TlsOptions } from "./tls.ts";

const CHECKS = [
  {
    name: "DATABASE_URL",
    usedBy: "앱",
    mode: "Transaction pooler",
    expectedPort: 6543,
  },
  {
    name: "DATABASE_URL_SESSION",
    usedBy: "마이그레이션과 시드",
    mode: "Session pooler",
    expectedPort: 5432,
  },
] as const;

const CONNECT_TIMEOUT_MS = 10_000;

async function check(
  entry: (typeof CHECKS)[number],
  tls: TlsOptions | null,
): Promise<boolean> {
  const label = `${entry.name} (${entry.usedBy})`;
  const target = readConnectionTarget(process.env[entry.name]);

  if (!target.ok && target.reason === "missing") {
    console.log(
      `[실패] ${label}: 주소가 없습니다. .env.local에 ${entry.name}을 넣어 주세요. 값은 Supabase 대시보드 Connect 창의 ${entry.mode} 주소입니다 (README의 "심바가 할 일").`,
    );
    return false;
  }
  if (!target.ok) {
    console.log(
      `[실패] ${label}: 주소 모양이 올바르지 않습니다. postgresql:// 로 시작하는 ${entry.mode} 주소를 통째로 복사했는지 확인해 주세요.`,
    );
    return false;
  }

  const where = `${target.host}:${target.port}`;
  if (tls === null) {
    console.log(
      `[실패] ${label}: 인증서 파일이 없어 ${where} 에 접속하지 않았습니다.`,
    );
    return false;
  }
  if (target.port !== entry.expectedPort) {
    console.log(
      `[주의] ${label}: 포트가 ${target.port}입니다. 이 변수에는 ${entry.mode}(포트 ${entry.expectedPort}) 주소가 들어가야 합니다.`,
    );
  }

  const client = new Client({
    host: target.host,
    port: target.port,
    user: target.user,
    password: target.password,
    database: target.database,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    ssl: tls,
  });
  // 접속한 뒤에 끊긴 연결이 프로세스를 죽이지 않게 한다.
  client.on("error", () => {});

  try {
    await client.connect();
    const result = await client.query<{ version: string }>(
      "select version() as version",
    );
    const version = result.rows[0]?.version.split(" ").slice(0, 2).join(" ");
    console.log(
      `[성공] ${label}: ${where} 에 연결했습니다 (서버 인증서 검증함). ${version}`,
    );
    return true;
  } catch (error) {
    console.log(
      `[실패] ${label}: ${where} 에 연결하지 못했습니다. ${describeError(error)}`,
    );
    return false;
  } finally {
    await client.end().catch(() => {});
  }
}

function readTlsOrReport(): TlsOptions | null {
  try {
    return readTlsOptions();
  } catch (error) {
    console.log(`[실패] 인증서: ${describeError(error)}`);
    return null;
  }
}

const tls = readTlsOrReport();
const results: boolean[] = [];
for (const entry of CHECKS) {
  results.push(await check(entry, tls));
}

const failed = results.filter((ok) => !ok).length;
console.log(
  failed === 0
    ? "DB 연결 확인: 모두 성공"
    : `DB 연결 확인: ${results.length}개 중 ${failed}개 실패`,
);
process.exitCode = failed === 0 ? 0 : 1;
