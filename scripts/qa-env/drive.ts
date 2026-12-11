/**
 * qa 개발 환경 시나리오를 단계로 잇는다 (B3-61 1·2번, QA3-01 6절의 `drive.zsh`를 다시 만든 것).
 * 테스트 잠금(scripts/test-lock.ts) 안에서 돈다. 잠금 밖에서 부르면 스스로 잠금을 잡고 다시 돈다.
 *
 *   node scripts/qa-env/drive.ts <단계> [<단계> ...]
 *
 * 단계 (적은 순서대로):
 *   db                       E2E용 로컬 DB(127.0.0.1:54329)를 띄운다. 빈 메모리 DB + 고정 계정 X와 시드
 *   server=<YYYY-MM-DD>      E2E 서버(127.0.0.1:3100)를 그 "오늘"로 띄운다. 떠 있으면 끄고 다시 띄운다(오늘 바꾸기)
 *   server=<날짜>,ai=<파일>   위 + 가짜 AI 대본(E2E_AI_SCRIPT, 예: e2e/ai-scripts/qa3-01.json)
 *   setup | delete | status  accounts.ts의 X·Y·Z 준비·지우기·상태
 *   app=<app.app 경로>        시뮬레이터에 앱을 설치한다 (mobile/scripts/maestro.sh가 만든 $TMPDIR/jipbap-maestro/app-plain/app.app 등)
 *   maestro=<흐름.yaml>       그 흐름을 시뮬레이터에서 돈다 (DEVICE, 기본 "iPhone SE (3rd generation)")
 *   run=<명령>               zsh로 그 명령을 돈다 (위젯 저장소 복사, qa의 확인 스크립트 등). 실패하면 멈춘다
 *   wait                     Ctrl+C까지 서버·DB를 띄워 둔다 (손으로 앱·API를 볼 때)
 *
 * 예 (QA3-01 drive.zsh와 같은 순서):
 *   node scripts/qa-env/drive.ts db server=2026-12-06 setup server=2026-12-08 \
 *     app=$TMPDIR/jipbap-maestro/app-plain/app.app maestro=x-then-out.yaml run='…위젯 저장소 복사…' maestro=y-in.yaml delete
 *
 * - 서버는 빌드한 .next를 쓴다(`next build`는 하지 않는다. 먼저 `pnpm build`). 서버 환경 변수는 db/e2e/server-env.ts 그대로라
 *   E2E DB 주소·빈 ANTHROPIC_API_KEY다 — 실제 Claude를 부르지 않고 개발·운영 DB에 닿지 않는다.
 * - 끝나면(실패·Ctrl+C 포함) 띄운 서버·DB를 끈다. 이미 54329·3100에 무엇이 떠 있으면 시작하지 않는다.
 */
import { type ChildProcess, spawn } from "node:child_process";
import { connect } from "node:net";
import { dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { LOCAL_E2E_HOST, LOCAL_E2E_PORT } from "../../db/e2e/local-target.ts";
import {
  E2E_SERVER_BASE_URL,
  E2E_SERVER_PORT,
  readE2eServerEnv,
} from "../../db/e2e/server-env.ts";
import { HELD_ENV } from "../test-lock.ts";
import { deleteAccounts, printStatus, setupAccounts } from "./accounts.ts";
import { checkServerTarget } from "./target.ts";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const READY_TIMEOUT_MS = 120_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type Step =
  | { kind: "db" }
  | { kind: "server"; today: string; aiScript: string | null }
  | { kind: "setup" | "delete" | "status" | "wait" }
  | { kind: "app"; path: string }
  | { kind: "maestro"; flow: string }
  | { kind: "run"; command: string };

/** 인자를 단계로 읽는다. 모르는 단계가 있으면 그 글자를 돌려준다. */
export function parseSteps(
  argv: readonly string[],
): Step[] | { unknown: string } {
  const steps: Step[] = [];
  for (const arg of argv) {
    const at = arg.indexOf("=");
    const name = at < 0 ? arg : arg.slice(0, at);
    const value = at < 0 ? "" : arg.slice(at + 1);
    if (at < 0 && ["db", "setup", "delete", "status", "wait"].includes(name)) {
      steps.push({ kind: name as "db" });
      continue;
    }
    if (name === "server") {
      const [today = "", ...options] = value.split(",");
      const ai = options.find((option) => option.startsWith("ai="));
      if (!DATE.test(today) || options.some((o) => !o.startsWith("ai="))) {
        return { unknown: arg };
      }
      steps.push({
        kind: "server",
        today,
        aiScript: ai === undefined ? null : ai.slice(3),
      });
      continue;
    }
    if (value === "") return { unknown: arg };
    if (name === "app") steps.push({ kind: "app", path: value });
    else if (name === "maestro") steps.push({ kind: "maestro", flow: value });
    else if (name === "run") steps.push({ kind: "run", command: value });
    else return { unknown: arg };
  }
  return steps;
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

async function waitFor(check: () => Promise<boolean>, what: string) {
  const until = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < until) {
    if (await check()) return;
    await sleep(500);
  }
  throw new Error(
    `${what}이(가) ${READY_TIMEOUT_MS / 1000}초 안에 뜨지 않았다`,
  );
}

function run(
  command: string,
  args: readonly string[],
  cwd = REPO_ROOT,
): Promise<number> {
  return new Promise((done) => {
    const child = spawn(command, args, { cwd, stdio: "inherit" });
    child.on("error", () => done(1));
    child.on("exit", (code) => done(code ?? 1));
  });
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
  const parsed = parseSteps(argv);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    console.error(
      `${Array.isArray(parsed) ? "단계가 없습니다" : `모르는 단계입니다: ${parsed.unknown}`} (쓰는 법: scripts/qa-env/README.md)`,
    );
    return 2;
  }
  const target = checkServerTarget(E2E_SERVER_BASE_URL, process.env);
  if (!target.ok) {
    console.error(target.reason);
    return 2;
  }
  for (const [host, port] of [
    [LOCAL_E2E_HOST, LOCAL_E2E_PORT],
    ["127.0.0.1", E2E_SERVER_PORT],
  ] as const) {
    if (await portOpen(host, port)) {
      console.error(
        `[qa-env] 포트 ${port}에 무엇이 이미 떠 있습니다. 잠금 밖에서 띄운 서버·DB를 끄고 다시 돌립니다.`,
      );
      return 1;
    }
  }

  const device = process.env.DEVICE ?? "iPhone SE (3rd generation)";
  let db: ChildProcess | null = null;
  let server: ChildProcess | null = null;
  const stopServer = async () => {
    if (server === null) return;
    server.kill("SIGTERM");
    server = null;
    await waitFor(
      async () => !(await portOpen("127.0.0.1", E2E_SERVER_PORT)),
      "서버 끄기",
    );
  };
  const stopAll = () => {
    server?.kill("SIGTERM");
    db?.kill("SIGTERM");
  };
  process.once("exit", stopAll);
  process.once("SIGINT", () => process.exit(130));

  try {
    for (const step of parsed) {
      console.log(`▶ ${step.kind}${"today" in step ? ` ${step.today}` : ""}`);
      switch (step.kind) {
        case "db":
          db = spawn(process.execPath, ["db/e2e/serve.ts"], {
            cwd: REPO_ROOT,
            stdio: "ignore",
          });
          await waitFor(
            () => portOpen(LOCAL_E2E_HOST, LOCAL_E2E_PORT),
            "E2E DB",
          );
          break;
        case "server":
          await stopServer();
          server = spawn(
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
                E2E_TODAY: step.today,
                ...(step.aiScript === null
                  ? {}
                  : { E2E_AI_SCRIPT: resolve(step.aiScript) }),
              },
            },
          );
          await waitFor(
            async () =>
              (await fetch(`${target.base}/api/today`).catch(() => null)) !==
              null,
            "E2E 서버",
          );
          break;
        case "setup":
          await setupAccounts(target.base);
          break;
        case "delete":
          await deleteAccounts(target.base);
          break;
        case "status":
          await printStatus(target.base);
          break;
        case "app":
          if ((await run("xcrun", ["simctl", "boot", device])) !== 0) {
            console.log("(이미 켜져 있음)");
          }
          if (
            (await run("xcrun", ["simctl", "install", device, step.path])) !== 0
          ) {
            throw new Error(`앱 설치 실패: ${step.path}`);
          }
          break;
        case "maestro": {
          const flow = resolve(step.flow);
          const code = await run(
            join(process.env.HOME ?? "", ".maestro", "bin", "maestro"),
            ["--device", device, "test", flow],
            dirname(flow),
          );
          if (code !== 0) throw new Error(`흐름 실패: ${step.flow}`);
          break;
        }
        case "run":
          if ((await run("zsh", ["-c", step.command])) !== 0) {
            throw new Error(`명령 실패: ${step.command}`);
          }
          break;
        case "wait":
          console.log(
            `서버 ${target.base} · DB ${LOCAL_E2E_HOST}:${LOCAL_E2E_PORT}. Ctrl+C로 끝냅니다.`,
          );
          await new Promise(() => {});
          break;
      }
    }
    console.log("모든 단계 끝");
    return 0;
  } catch (error) {
    console.error(`[qa-env] 멈춤: ${(error as Error).message}`);
    return 1;
  } finally {
    stopAll();
  }
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
