/**
 * 두 계정 섞임 회귀 검사 (QA3-01을 옮긴 것, docs/qa-report-v3.md). **빌드한 Next 서버 + E2E용 로컬 DB**로 한 번에 돌린다.
 * 개발용·운영 DB에는 닿지 않는다 (db/e2e: PGlite 127.0.0.1:54329, 뜰 때마다 빈 DB). 실제 Claude도 부르지 않는다(가짜 AI 대본).
 *
 *   node scripts/mixing-e2e/run.ts             next build → E2E DB → next start(오늘 2026-12-06) → 검사 → 모두 끔
 *   node scripts/mixing-e2e/run.ts --no-build  이미 빌드한 .next를 쓴다 (표준 검사 --keep worktree 안 등)
 *
 * - 테스트 잠금을 잡는다 (scripts/test-lock.ts). 포트 54329·3100을 쓰기 때문이다. 이미 잠금 안이면 그대로 돈다.
 * - 서버 환경 변수는 db/e2e/server-env.ts(readE2eServerEnv) + E2E_TODAY + E2E_AI_SCRIPT + 실행마다 새로 만든 CRON_SECRET뿐이다.
 *   이 스크립트의 환경을 통째로 넘기지는 않지만, `next start`는 저장소 폴더의 .env.local을 스스로 읽는다. 넘긴 값이 이기므로
 *   readE2eServerEnv가 ANTHROPIC_API_KEY를 빈 값으로 넘겨 실제 키를 막는다 (서버 쪽 막은 data/ai/claude.ts의 hasAiKey).
 * - 가짜 AI 대본(e2e/ai-scripts/qa3-01.json)은 임시 폴더에 복사해 쓴다. 검사가 실행 중에 줄을 더하기 때문이다.
 * - 이 스크립트가 든 저장소 폴더에서 돈다. Node 26, ./node_modules/.bin을 직접 부른다 (pnpm 스크립트를 거치지 않는다).
 * - 결과: 확인마다 "통과/실패 [번호] 이름" 한 줄, 마지막에 합계. 실패가 하나라도 있으면 종료 코드 1.
 */
import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, mkdtempSync, rmSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { LOCAL_E2E_HOST, LOCAL_E2E_PORT } from "../../db/e2e/local-target.ts";
import {
  E2E_SERVER_BASE_URL,
  E2E_SERVER_PORT,
  readE2eServerEnv,
} from "../../db/e2e/server-env.ts";
import { runMixingChecks, SERVER_TODAY } from "./check.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const HELD_ENV = "JIPBAP_TEST_LOCK_PID";
const READY_TIMEOUT_MS = 120_000;
const AI_SCRIPT = join(REPO_ROOT, "e2e", "ai-scripts", "qa3-01.json");

function run(command: string, args: readonly string[]): Promise<number> {
  return new Promise((done) => {
    const child = spawn(command, args, { cwd: REPO_ROOT, stdio: "inherit" });
    child.on("error", () => done(1));
    child.on("exit", (code) => done(code ?? 1));
  });
}

function portOpen(host: string, port: number): Promise<boolean> {
  return new Promise((done) => {
    const socket = connect({ host, port });
    socket.once("connect", () => {
      socket.destroy();
      done(true);
    });
    socket.once("error", () => done(false));
  });
}

async function waitFor(
  check: () => Promise<boolean>,
  what: string,
): Promise<void> {
  const until = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < until) {
    if (await check()) return;
    await sleep(500);
  }
  throw new Error(
    `${what}이(가) ${READY_TIMEOUT_MS / 1000}초 안에 뜨지 않았다`,
  );
}

async function main(argv: readonly string[]): Promise<number> {
  if (process.env[HELD_ENV] === undefined) {
    return run(process.execPath, [
      join(REPO_ROOT, "scripts", "test-lock.ts"),
      process.execPath,
      fileURLToPath(import.meta.url),
      ...argv,
    ]);
  }
  const unknown = argv.filter((arg) => arg !== "--no-build");
  if (unknown.length > 0) {
    console.error(
      `모르는 인자입니다: ${unknown.join(" ")} (쓰는 법: node scripts/mixing-e2e/run.ts [--no-build])`,
    );
    return 2;
  }
  if (!argv.includes("--no-build")) {
    const built = await run(join(REPO_ROOT, "node_modules", ".bin", "next"), [
      "build",
    ]);
    if (built !== 0) return built;
  }
  for (const [host, port] of [
    [LOCAL_E2E_HOST, LOCAL_E2E_PORT],
    ["127.0.0.1", E2E_SERVER_PORT],
  ] as const) {
    if (await portOpen(host, port)) {
      console.error(
        `[섞임 검사] 포트 ${port}에 무엇이 이미 떠 있다. 잠금 밖에서 띄운 서버·DB를 끄고 다시 돌린다.`,
      );
      return 1;
    }
  }

  const work = mkdtempSync(join(tmpdir(), "jipbap-mixing-e2e-"));
  const aiScriptPath = join(work, "ai-script.json");
  copyFileSync(AI_SCRIPT, aiScriptPath);
  const cronSecret = randomBytes(24).toString("hex");

  const children: ChildProcess[] = [];
  const stopAll = () => {
    for (const child of children) child.kill("SIGTERM");
  };
  process.once("exit", stopAll);
  const started = Date.now();

  try {
    children.push(
      spawn(process.execPath, ["db/e2e/serve.ts"], {
        cwd: REPO_ROOT,
        stdio: "ignore",
      }),
    );
    await waitFor(() => portOpen(LOCAL_E2E_HOST, LOCAL_E2E_PORT), "E2E DB");

    children.push(
      spawn(
        join(REPO_ROOT, "node_modules", ".bin", "next"),
        ["start", "-p", String(E2E_SERVER_PORT), "-H", "127.0.0.1"],
        {
          cwd: REPO_ROOT,
          stdio: ["ignore", "ignore", "inherit"],
          env: {
            PATH: process.env.PATH,
            HOME: process.env.HOME,
            NODE_ENV: "production",
            ...readE2eServerEnv(),
            E2E_TODAY: SERVER_TODAY,
            E2E_AI_SCRIPT: aiScriptPath,
            CRON_SECRET: cronSecret,
          },
        },
      ),
    );
    await waitFor(
      async () =>
        (await fetch(`${E2E_SERVER_BASE_URL}/api/today`).catch(() => null)) !==
        null,
      "Next 서버",
    );

    const checks = await runMixingChecks({
      base: E2E_SERVER_BASE_URL,
      aiScriptPath,
      cronSecret,
    });
    const failed = checks.filter((check) => !check.pass);
    const seconds = Math.round((Date.now() - started) / 1000);
    console.log(
      failed.length === 0
        ? `\n두 계정 섞임 검사: 확인 ${checks.length}개 모두 통과 (${seconds}초)`
        : `\n두 계정 섞임 검사: 확인 ${checks.length}개 중 ${failed.length}개 실패 (${seconds}초)`,
    );
    return failed.length === 0 ? 0 : 1;
  } finally {
    stopAll();
    rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
