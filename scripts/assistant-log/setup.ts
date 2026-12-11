/**
 * `pnpm ai-logs:setup` — 말로 시키기 기록 내려받기의 처음 한 번 준비 (api-v3 19.8, B3-79, SB3-04 7번).
 *
 * 운영(기본): `db:prod:setup`과 같은 방식으로 운영 DB에 한 번 접속한다(주소를 화면에 안 보이게 붙여 넣기,
 * 세션 풀러·개발 프로젝트 아님 검사, `prod` 입력, db/production/connect.ts). 그다음:
 * 1. `role = 'admin'`인 계정(심바) 하나를 찾는다. 없거나 둘 이상이면 멈춘다.
 * 2. 읽기 전용 역할을 만들거나 비밀번호를 바꾸고, 그 계정 줄만 읽는 정책을 둔다(reader-role.ts).
 * 3. 그 역할의 주소를 `~/.jipbap/assistant-log-reader.env`(0600)에 쓴다. 관리자 주소·비밀번호는 어디에도 남기지 않는다.
 * 4. 그 역할로 다시 접속해, 기록을 읽을 수 있고 다른 표와 쓰기는 막혔는지 확인한다.
 *
 * 개발 DB 시험(`--dev --email <이메일>`): .env.local의 개발 DB(DATABASE_URL_SESSION)에 같은 일을 한다.
 * 계정은 이메일로 고르고, 파일은 `~/.jipbap/assistant-log-reader.dev.env`다. 운영 파일을 건드리지 않는다.
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { Client, type Pool } from "pg";
import { readConnectionTarget } from "../../db/connection-target.ts";
import { connectProduction } from "../../db/production/connect.ts";
import { readProjectRef } from "../../db/production/target.ts";
import { describeError } from "../../db/run-script.ts";
import { readTlsOptions } from "../../db/tls.ts";
import { parseSetupArgs, UsageError } from "./args.ts";
import { writeReaderConfig } from "./local-files.ts";
import {
  checkReaderAccess,
  READER_ROLE,
  type ReaderCheck,
  type SqlClient,
  setUpReaderRole,
} from "./reader-role.ts";

const CONNECT_TIMEOUT_MS = 10_000;
// Supabase 풀러가 새 역할·새 비밀번호를 알아보기까지 잠깐 걸릴 수 있다
const READER_CONNECT_ATTEMPTS = 5;
const READER_RETRY_WAIT_MS = 3_000;

type Endpoint = { host: string; port: number; database: string };
type Admin = {
  client: SqlClient;
  close: () => Promise<void>;
  projectRef: string;
  endpoint: Endpoint;
};

async function connectDevelopmentAdmin(): Promise<Admin> {
  let text: string;
  try {
    text = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
  } catch {
    throw new Error(
      ".env.local이 없습니다. 개발 DB 시험은 저장소 맨 위에서 돌립니다.",
    );
  }
  const target = readConnectionTarget(parseEnv(text).DATABASE_URL_SESSION);
  const projectRef = target.ok ? readProjectRef(target.user) : null;
  if (!target.ok || projectRef === null || target.port !== 5432) {
    throw new Error(
      ".env.local의 DATABASE_URL_SESSION이 Supabase 세션 풀러 주소가 아닙니다.",
    );
  }
  const client = new Client({
    host: target.host,
    port: target.port,
    user: target.user,
    password: target.password,
    database: target.database,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    ssl: readTlsOptions(),
  });
  await client.connect();
  console.log(`개발 DB(.env.local) 프로젝트 ${projectRef}에 접속했습니다.`);
  return {
    client,
    close: () => client.end(),
    projectRef,
    endpoint: {
      host: target.host,
      port: target.port,
      database: target.database,
    },
  };
}

async function connectProductionAdmin(): Promise<Admin> {
  const { pool, projectRef } = await connectProduction(
    "말로 시키기 기록 내려받기를 준비합니다: 운영 DB에 읽기 전용 역할을 만들고, 그 접속 값을 이 컴퓨터의 저장소 밖 파일에 씁니다.",
  );
  const options = (pool as Pool & { options: Endpoint }).options;
  const connection = await pool.connect();
  return {
    client: connection,
    close: async () => {
      connection.release();
      await pool.end();
    },
    projectRef,
    endpoint: {
      host: options.host,
      port: options.port,
      database: options.database,
    },
  };
}

async function findAccount(
  client: SqlClient,
  email: string | null,
): Promise<{ id: string; email: string }> {
  const { rows } =
    email === null
      ? await client.query(
          `select id, email from public."user" where role = 'admin' order by created_at`,
        )
      : await client.query(
          `select id, email from public."user" where lower(email) = $1`,
          [email],
        );
  if (rows.length !== 1) {
    throw new Error(
      email === null
        ? `관리자 계정이 ${rows.length}개입니다. 하나일 때만 준비합니다. 아무것도 바꾸지 않았습니다.`
        : "그 이메일의 계정을 찾지 못했습니다. 아무것도 바꾸지 않았습니다.",
    );
  }
  const [row] = rows;
  return { id: String(row?.id), email: String(row?.email) };
}

const wait = (ms: number) =>
  new Promise((resolveWait) => setTimeout(resolveWait, ms));

async function checkAsReader(
  endpoint: Endpoint,
  user: string,
  password: string,
): Promise<ReaderCheck> {
  for (let attempt = 1; ; attempt += 1) {
    const client = new Client({
      ...endpoint,
      user,
      password,
      connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
      ssl: readTlsOptions(),
    });
    try {
      await client.connect();
      return await checkReaderAccess(client);
    } catch (error) {
      if (attempt >= READER_CONNECT_ATTEMPTS) {
        throw new Error(
          `읽기 전용 역할로 접속하지 못했습니다 (${describeError(error)}). 역할과 파일은 만들었습니다. 잠시 뒤 같은 명령을 다시 돌려 주세요.`,
        );
      }
      await wait(READER_RETRY_WAIT_MS);
    } finally {
      await client.end().catch(() => {});
    }
  }
}

async function main(): Promise<void> {
  const args = parseSetupArgs(process.argv.slice(2));
  const admin =
    args.target === "production"
      ? await connectProductionAdmin()
      : await connectDevelopmentAdmin();
  const password = randomBytes(32).toString("base64url");
  let account: { id: string; email: string };
  try {
    account = await findAccount(
      admin.client,
      args.target === "production" ? null : args.email,
    );
    console.log(`기록을 내려받을 계정: ${account.email}`);
    await setUpReaderRole(admin.client, account.id, password);
  } finally {
    await admin.close();
  }
  console.log(
    `[성공] 읽기 전용 역할 ${READER_ROLE}을(를) 준비했습니다 (비밀번호를 새로 만듦, 이 계정의 기록만 읽음).`,
  );

  const user = `${READER_ROLE}.${admin.projectRef}`;
  const url = `postgresql://${user}:${password}@${admin.endpoint.host}:${admin.endpoint.port}/${admin.endpoint.database}`;
  const path = writeReaderConfig({
    target: args.target,
    url,
    userId: account.id,
    account: account.email,
    projectRef: admin.projectRef,
    setUpAt: new Date().toISOString(),
  });
  console.log(`[성공] 접속 값 파일을 썼습니다: ${path} (나만 읽기)`);

  const check = await checkAsReader(admin.endpoint, user, password);
  if (!check.otherTablesDenied || !check.writeDenied || !check.restrictedRole) {
    throw new Error(
      "읽기 전용 역할이 다른 표를 읽거나, 쓰거나, RLS를 건너뛸 수 있습니다. 멈췄습니다. 이 결과를 팀에 알려 주세요.",
    );
  }
  console.log(
    `[성공] 확인: 그 역할로 기록 ${check.visibleLogs}줄이 보이고, 다른 표 읽기·쓰기·RLS 건너뛰기는 막혀 있습니다.`,
  );
  console.log(
    args.target === "production"
      ? "이제 pnpm ai-logs:download --from <시작 날짜> --to <끝 날짜> 로 내려받습니다."
      : "이제 pnpm ai-logs:download --dev --from <시작 날짜> --to <끝 날짜> 로 내려받습니다.",
  );
}

try {
  await main();
} catch (error) {
  console.error(
    `[실패] 기록 내려받기 준비: ${error instanceof UsageError ? error.message : describeError(error)}`,
  );
  process.exitCode = 1;
}
