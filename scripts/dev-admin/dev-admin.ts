/**
 * 개발 DB의 개발용 관리자 계정 (B3-56, docs/api-v3.md 21장). 저장소 맨 위 폴더에서 Node 26으로 돈다.
 *
 *   pnpm dev-admin setup                  계정이 없으면 만들고(비밀번호는 새로 만들어 파일에), 있으면 승인됨·관리자로 맞춘 뒤 로그인을 확인한다
 *   pnpm dev-admin setup --new-password   비밀번호를 새로 만들어 바꾼다 (파일을 잃었거나 새었을 때). 심바는 비밀번호 관리자 항목도 바꾼다
 *   pnpm dev-admin check                  계정 상태와 파일의 비밀번호로 로그인되는지 본다 (아무것도 바꾸지 않는다. 확인용 세션 하나는 만들고 바로 지운다)
 *   pnpm dev-admin copy                   파일의 비밀번호를 클립보드에 넣는다 (화면에 보이지 않음, DB에 접속하지 않음). SB3-04 1번
 *
 * - 대상은 .env.local의 DATABASE_URL_SESSION(개발용)뿐이고, 운영 프로젝트면 거절한다(target.ts).
 * - 비밀번호는 저장소 밖 ~/jipbap-dev/dev-admin.json(0600)에만 있다. 화면·로그·저장소에 내지 않는다(password-file.ts).
 * - 계정이 지워졌으면(예: `pnpm db:restore:dev`로 다른 백업을 넣음) setup을 다시 돌린다. 파일의 비밀번호를 그대로 써서 다시 만든다.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { runScript } from "../../db/run-script.ts";
import * as schema from "../../db/schema.ts";
import { readTlsOptions } from "../../db/tls.ts";
import {
  readerConfigPath,
  repositoryRoot,
} from "../assistant-log/local-files.ts";
import {
  DEV_ADMIN,
  type DevAdminCheck,
  devAdminExists,
  ensureDevAdmin,
  generateDevAdminPassword,
  verifyDevAdmin,
} from "./account.ts";
import {
  devAdminPasswordPath,
  readDevAdminPasswordFile,
  writeDevAdminPasswordFile,
} from "./password-file.ts";
import { describeDevAdminRejection, readDevAdminTarget } from "./target.ts";

const USAGE =
  "쓰는 법: pnpm dev-admin setup [--new-password] | check | copy (docs/api-v3.md 21장)";

function readTextOrNull(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

function connectDevelopment() {
  const target = readDevAdminTarget({
    env: process.env,
    envLocalText: readTextOrNull(join(repositoryRoot(), ".env.local")),
    productionReaderText: readTextOrNull(readerConfigPath("production")),
  });
  if (!target.ok) throw new Error(describeDevAdminRejection(target.reason));
  const pool = new Pool({
    host: target.host,
    port: target.port,
    user: target.user,
    password: target.password,
    database: target.database,
    max: 1,
    connectionTimeoutMillis: 10_000,
    ssl: readTlsOptions(),
  });
  pool.on("error", () => {});
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

function describeCheck(check: DevAdminCheck): string[] {
  const mark = (ok: boolean) => (ok ? "예" : "아니오");
  return [
    `계정: ${DEV_ADMIN.email} — 있음 ${mark(check.exists)}, 승인됨 ${mark(check.approved)}, 관리자 ${mark(check.admin)}, 파일의 비밀번호로 로그인 ${mark(check.signIn)}`,
  ];
}

function isHealthy(check: DevAdminCheck): boolean {
  return check.exists && check.approved && check.admin && check.signIn;
}

async function setup(newPassword: boolean): Promise<void> {
  const saved = readDevAdminPasswordFile();
  const { db, close } = connectDevelopment();
  try {
    if (saved === null && !newPassword && (await devAdminExists(db))) {
      throw new Error(
        `개발 DB에 ${DEV_ADMIN.email} 계정은 있는데 비밀번호 파일(${devAdminPasswordPath()})이 없습니다. ` +
          "pnpm dev-admin setup --new-password 로 비밀번호를 새로 만들어 주세요 (심바는 비밀번호 관리자 항목도 바꿈). 아무것도 바꾸지 않았습니다.",
      );
    }
    let password = saved?.password ?? null;
    if (password === null || newPassword) {
      // 파일을 먼저 쓴다. DB에 넣다가 실패해도 다음 setup이 같은 비밀번호로 이어서 한다.
      password = generateDevAdminPassword();
      writeDevAdminPasswordFile({
        purpose:
          "집밥 플래너 개발 DB의 개발용 관리자 (B3-56). 비밀번호 관리자에 넣고, 다른 곳에 옮기지 않습니다. pnpm dev-admin copy",
        email: DEV_ADMIN.email,
        password,
        createdAt: new Date().toISOString(),
      });
    }
    const result = await ensureDevAdmin(db, {
      password,
      resetPassword: newPassword,
    });
    const check = await verifyDevAdmin(db, password);
    console.log(
      result.created
        ? `[성공] 개발 DB에 개발용 관리자 계정을 만들었습니다: ${DEV_ADMIN.email}`
        : result.passwordChanged
          ? `[성공] ${DEV_ADMIN.email}의 비밀번호를 새로 만들었습니다 (그 계정의 세션은 모두 끊김). 비밀번호 관리자 항목도 바꿔 주세요.`
          : `[성공] ${DEV_ADMIN.email} 계정이 이미 있어 승인됨·관리자인지만 맞췄습니다 (비밀번호는 그대로).`,
    );
    for (const line of describeCheck(check)) console.log(line);
    console.log(
      `비밀번호는 화면에 보이지 않습니다. ${devAdminPasswordPath()} (나만 읽기)에 있고, pnpm dev-admin copy 로 클립보드에 넣습니다.`,
    );
    if (!isHealthy(check)) {
      throw new Error(
        "확인이 끝나지 않았습니다. 파일의 비밀번호로 로그인되지 않으면 pnpm dev-admin setup --new-password 로 다시 만들어 주세요.",
      );
    }
  } finally {
    await close();
  }
}

async function check(): Promise<void> {
  const saved = readDevAdminPasswordFile();
  if (saved === null) {
    throw new Error(
      `비밀번호 파일(${devAdminPasswordPath()})이 없습니다. pnpm dev-admin setup 을 먼저 돌립니다.`,
    );
  }
  const { db, close } = connectDevelopment();
  try {
    const result = await verifyDevAdmin(db, saved.password);
    for (const line of describeCheck(result)) console.log(line);
    if (!isHealthy(result)) {
      throw new Error(
        "개발용 관리자 계정이 준비돼 있지 않습니다. pnpm dev-admin setup 으로 다시 맞춥니다.",
      );
    }
    console.log("[성공] 개발용 관리자 계정으로 로그인됩니다.");
  } finally {
    await close();
  }
}

function copy(): void {
  const saved = readDevAdminPasswordFile();
  if (saved === null) {
    throw new Error(
      `비밀번호 파일(${devAdminPasswordPath()})이 없습니다. 팀(be)에게 pnpm dev-admin setup 을 부탁해 주세요.`,
    );
  }
  const copied = spawnSync("pbcopy", [], { input: saved.password });
  if (copied.status !== 0) {
    throw new Error(
      "클립보드에 넣지 못했습니다 (pbcopy). 맥의 터미널에서 실행해 주세요.",
    );
  }
  console.log(
    `[성공] ${saved.email}의 비밀번호를 클립보드에 넣었습니다 (화면에는 보이지 않음). 이제 암호 앱에 붙여 넣습니다.`,
  );
}

const [command, ...flags] = process.argv.slice(2);

await runScript("개발용 관리자", async () => {
  if (command === "setup" && flags.every((f) => f === "--new-password")) {
    await setup(flags.includes("--new-password"));
    return;
  }
  if (command === "check" && flags.length === 0) return check();
  if (command === "copy" && flags.length === 0) return copy();
  throw new Error(USAGE);
});
