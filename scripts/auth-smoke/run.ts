/**
 * 로그인 스모크를 **빌드한 Next 서버 + E2E용 로컬 DB**로 한 번에 돌린다 (scripts/auth-smoke/check.ts).
 * 개발용·운영 DB에는 닿지 않는다 (db/e2e: PGlite 127.0.0.1:54329, 뜰 때마다 빈 DB).
 *
 *   node scripts/auth-smoke/run.ts            next build → E2E DB → next start → 스모크 → 모두 끔
 *   node scripts/auth-smoke/run.ts --no-build 이미 빌드한 .next를 쓴다 (표준 검사의 build 뒤 등)
 *
 * - 테스트 잠금을 잡는다 (scripts/test-lock.ts). 포트 54329와 서버 포트를 쓰기 때문이다. 이미 잠금 안이면 그대로 돈다.
 * - 서버의 세션 서명 키(BETTER_AUTH_SECRET)는 실행마다 새로 만든다. 출력하지 않는다.
 * - 이 스크립트가 든 저장소 폴더에서 돈다. Node 26, ./node_modules/.bin을 직접 부른다 (pnpm 스크립트를 거치지 않는다).
 */
import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { connect } from "node:net";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { LOCAL_E2E_HOST, LOCAL_E2E_PORT } from "../../db/e2e/local-target.ts";
import { readE2eServerEnv } from "../../db/e2e/server-env.ts";
import { runAuthSmoke } from "./check.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const HELD_ENV = "JIPBAP_TEST_LOCK_PID";
const SERVER_PORT = 3208;
const READY_TIMEOUT_MS = 120_000;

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
  if (!argv.includes("--no-build")) {
    const built = await run(join(REPO_ROOT, "node_modules", ".bin", "next"), [
      "build",
    ]);
    if (built !== 0) return built;
  }
  if (await portOpen(LOCAL_E2E_HOST, LOCAL_E2E_PORT)) {
    console.error(
      `[로그인 스모크] 포트 ${LOCAL_E2E_PORT}에 무엇이 이미 떠 있다. 끄고 다시 돌린다.`,
    );
    return 1;
  }

  const children: ChildProcess[] = [];
  const stopAll = () => {
    for (const child of children) child.kill("SIGTERM");
  };
  process.once("exit", stopAll);

  try {
    children.push(
      spawn(process.execPath, ["db/e2e/serve.ts"], {
        cwd: REPO_ROOT,
        stdio: "ignore",
      }),
    );
    await waitFor(() => portOpen(LOCAL_E2E_HOST, LOCAL_E2E_PORT), "E2E DB");

    const base = `http://127.0.0.1:${SERVER_PORT}`;
    children.push(
      spawn(
        join(REPO_ROOT, "node_modules", ".bin", "next"),
        ["start", "-p", String(SERVER_PORT), "-H", "127.0.0.1"],
        {
          cwd: REPO_ROOT,
          stdio: ["ignore", "ignore", "inherit"],
          env: {
            ...process.env,
            ...readE2eServerEnv(),
            BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
            BETTER_AUTH_URL: base,
          },
        },
      ),
    );
    await waitFor(
      async () =>
        (await fetch(`${base}/robots.txt`).catch(() => null)) !== null,
      "Next 서버",
    );

    const steps = await runAuthSmoke(base, false);
    for (const step of steps) {
      console.log(
        `${step.actual === step.expected ? "통과" : "실패"}  ${step.name} (받은 값 ${step.actual})`,
      );
    }
    const failed = steps.filter((step) => step.actual !== step.expected);
    console.log(
      failed.length === 0
        ? `로그인 스모크 (빌드한 Next 서버): ${steps.length}개 모두 통과`
        : `로그인 스모크 (빌드한 Next 서버): ${failed.length}개 실패`,
    );
    return failed.length === 0 ? 0 : 1;
  } finally {
    stopAll();
  }
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
