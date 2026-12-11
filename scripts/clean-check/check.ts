/**
 * 표준 검사 (v2 회고 4장, TEAM.md "공용 작업 공간과 검사"). 커밋 하나를 깨끗한 곳에서 처음부터 검사한다.
 *
 *   node scripts/clean-check/check.ts [--ref <커밋>] [--keep]
 *   node scripts/clean-check/check.ts --here [--only <. | mobile | extension>]   (GitHub Actions용, 아래)
 *
 * 1. 테스트 잠금을 잡는다 (scripts/test-lock.ts). 이미 잠금 안이면 그대로 돈다.
 * 2. 임시 폴더(os.tmpdir())에 그 커밋의 git worktree를 만든다. 작업 트리의 커밋 안 된 변경은 들어가지 않는다.
 * 3. 그 worktree 안에서만 `pnpm install --frozen-lockfile`을 돌린다. 메인 트리의 node_modules를 링크·복사로 붙이지 않는다.
 *    - 설치 전에 worktree에 node_modules가 이미 있으면 멈춘다 (누가 붙여 둔 것).
 *    - 설치 뒤 worktree의 node_modules 링크가 worktree 밖을 가리키면 멈춘다.
 *    - 메인 트리의 node_modules 기록(.modules.yaml)이 검사 도중 바뀌면 멈춘다 (12/1 공용 링크 808개 사고).
 * 4. `./node_modules/.bin/…`을 직접 부른다 (pnpm 스크립트를 거치지 않는다):
 *    루트 next typegen·tsc·biome·next build·로그인 스모크(빌드한 서버, scripts/auth-smoke/run.ts)·vitest, mobile tsc·biome(lint)·jest, extension tsc·biome·vitest.
 *    하나가 실패해도 나머지를 끝까지 돌리고 마지막에 표로 보인다. 하나라도 실패하면 종료 코드 1.
 * 5. 끝나면(성공·실패·Ctrl+C) worktree를 지운다. --keep이면 남기고 경로를 알려 준다.
 *
 * --here: 이 스크립트가 든 저장소 폴더에서 4번의 검사만 돈다. 잠금·worktree·설치를 하지 않는다. GitHub Actions처럼 이미 깨끗한 체크아웃에
 * 설치까지 마친 곳에서 쓴다 (docs/ops-automation-design.md 2장). --only로 한 작업 공간만 고른다. 맥에서 쓰지 않는다.
 *
 * Node 내장 모듈만 쓴다. Node 26(package.json engines)에서 돌린다.
 */
import { type SpawnSyncReturns, spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const HELD_ENV = "JIPBAP_TEST_LOCK_PID";
/** node_modules를 가진 작업 공간. 순서대로 설치 뒤 링크를 확인한다. */
export const PACKAGE_DIRS = [".", "mobile", "extension"] as const;

export type CheckStep = {
  name: string;
  /** worktree 안의 폴더 */
  dir: (typeof PACKAGE_DIRS)[number];
  args: readonly string[];
} & (
  | {
      /** 그 폴더의 node_modules/.bin 안 실행 파일 */
      bin: string;
      script?: undefined;
    }
  | {
      /** 그 폴더 기준 Node 스크립트 경로. 지금 돌고 있는 Node로 부른다 */
      script: string;
      bin?: undefined;
    }
);

export const CHECK_STEPS: readonly CheckStep[] = [
  { name: "루트 next typegen", dir: ".", bin: "next", args: ["typegen"] },
  { name: "루트 tsc", dir: ".", bin: "tsc", args: ["--noEmit"] },
  { name: "루트 biome", dir: ".", bin: "biome", args: ["check"] },
  { name: "루트 next build", dir: ".", bin: "next", args: ["build"] },
  // 빌드한 Next 서버 + E2E용 로컬 DB에 앱 모양의 로그인 요청을 보낸다 (vitest가 못 잡는 실제 요청 객체 문제, 1ebe7db)
  {
    name: "루트 로그인 스모크 (빌드한 서버)",
    dir: ".",
    script: "scripts/auth-smoke/run.ts",
    args: ["--no-build"],
  },
  { name: "루트 vitest", dir: ".", bin: "vitest", args: ["run"] },
  { name: "mobile tsc", dir: "mobile", bin: "tsc", args: ["--noEmit"] },
  // mobile package.json의 lint(`biome check`)와 같다
  { name: "mobile biome", dir: "mobile", bin: "biome", args: ["check"] },
  { name: "mobile jest", dir: "mobile", bin: "jest", args: ["--ci"] },
  { name: "extension tsc", dir: "extension", bin: "tsc", args: ["--noEmit"] },
  { name: "extension biome", dir: "extension", bin: "biome", args: ["check"] },
  { name: "extension vitest", dir: "extension", bin: "vitest", args: ["run"] },
];

export type Options = {
  ref: string;
  keep: boolean;
  here: boolean;
  only: (typeof PACKAGE_DIRS)[number] | null;
};

export function parseArgs(argv: readonly string[]): Options | string {
  const options: Options = {
    ref: "HEAD",
    keep: false,
    here: false,
    only: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--keep") options.keep = true;
    else if (arg === "--here") options.here = true;
    else if (arg === "--only") {
      const value = argv[i + 1];
      if (!PACKAGE_DIRS.includes(value as (typeof PACKAGE_DIRS)[number])) {
        return `--only 뒤에는 ${PACKAGE_DIRS.join(", ")} 중 하나를 적어 주세요`;
      }
      options.only = value as (typeof PACKAGE_DIRS)[number];
      i++;
    } else if (arg === "--ref") {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) {
        return "--ref 뒤에 커밋을 적어 주세요 (예: --ref fd1b4a3)";
      }
      options.ref = value;
      i++;
    } else return `모르는 인자입니다: ${arg}`;
  }
  if (!options.here && options.only !== null) {
    return "--only는 --here와 함께만 씁니다";
  }
  if (options.here && (options.keep || options.ref !== "HEAD")) {
    return "--here는 지금 폴더를 검사하므로 --ref, --keep과 함께 쓰지 않습니다";
  }
  return options;
}

/** 검사 단계를 돌리고 결과 표를 출력한다. 하나라도 실패하면 false. */
async function runSteps(
  root: string,
  steps: readonly CheckStep[],
  label: string,
): Promise<boolean> {
  const results: { step: CheckStep; code: number; seconds: number }[] = [];
  for (const step of steps) {
    const cwd = join(root, step.dir);
    const [command, args] =
      step.script === undefined
        ? [join(cwd, "node_modules", ".bin", step.bin), step.args]
        : [process.execPath, [join(cwd, step.script), ...step.args]];
    console.log(
      `\n[표준 검사] ▶ ${step.name}: ${step.script === undefined ? `${step.dir}/node_modules/.bin/${step.bin}` : `node ${step.script}`} ${step.args.join(" ")}`,
    );
    const started = Date.now();
    const code = await run(command, args, cwd);
    results.push({ step, code, seconds: (Date.now() - started) / 1000 });
  }
  console.log(`\n[표준 검사] ${label} 결과`);
  for (const { step, code, seconds } of results) {
    console.log(
      `  ${code === 0 ? "통과" : "실패"}  ${step.name} (${seconds.toFixed(0)}초)`,
    );
  }
  return results.every((result) => result.code === 0);
}

function isInside(path: string, root: string): boolean {
  const rel = relative(root, path);
  return rel === "" || (!rel.startsWith("..") && !rel.startsWith(sep));
}

/** node_modules 한 폴더 안의 링크(스코프 폴더 한 단계 포함)를 모은다. */
function linksIn(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const stat = lstatSync(path);
    if (stat.isSymbolicLink()) found.push(path);
    else if (name.startsWith("@") && stat.isDirectory()) {
      for (const inner of readdirSync(path)) {
        const innerPath = join(path, inner);
        if (lstatSync(innerPath).isSymbolicLink()) found.push(innerPath);
      }
    }
  }
  return found;
}

/**
 * worktree의 node_modules 링크 가운데 worktree 밖을 가리키거나 끊어진 것을 돌려준다.
 * pnpm은 패키지를 `node_modules/.pnpm/` 안에 두고 그쪽으로 링크하므로, 제대로 설치됐으면 모두 worktree 안이다.
 */
export function findForeignLinks(worktree: string): string[] {
  const root = realpathSync(worktree);
  const problems: string[] = [];
  for (const pkg of PACKAGE_DIRS) {
    const modules = join(root, pkg, "node_modules");
    for (const link of [
      ...linksIn(modules),
      ...linksIn(join(modules, ".pnpm", "node_modules")),
    ]) {
      let target: string;
      try {
        target = realpathSync(link);
      } catch {
        problems.push(`${relative(root, link)} → (끊어짐)`);
        continue;
      }
      if (!isInside(target, root)) {
        problems.push(`${relative(root, link)} → ${target}`);
      }
    }
  }
  return problems;
}

/** 설치 전 확인: worktree에 node_modules가 이미 있으면(링크든 폴더든) 누가 붙여 둔 것이다. */
export function findPreexistingNodeModules(worktree: string): string[] {
  return PACKAGE_DIRS.map((pkg) => join(worktree, pkg, "node_modules")).filter(
    (path) => {
      try {
        lstatSync(path);
        return true;
      } catch {
        return false;
      }
    },
  );
}

/** 메인 트리 node_modules의 설치 기록. 검사 도중 바뀌면 누가 메인 트리에 설치한 것이다. */
function mainTreeStamp(): string {
  const path = join(REPO_ROOT, "node_modules", ".modules.yaml");
  try {
    return `${statSync(path).mtimeMs}`;
  } catch {
    return "(없음)";
  }
}

function git(args: readonly string[], cwd = REPO_ROOT): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} 실패: ${result.stderr.trim()}`);
  }
  return result.stdout.trim();
}

/** package.json의 packageManager와 같은 버전의 pnpm을 찾는다. PATH의 pnpm, 없으면 corepack. */
function findPnpm(): readonly string[] {
  const wanted = JSON.parse(
    readFileSync(join(REPO_ROOT, "package.json"), "utf8"),
  ).packageManager?.replace(/^pnpm@/, "");
  const candidates: (readonly string[])[] = [["pnpm"], ["corepack", "pnpm"]];
  for (const command of candidates) {
    const [bin, ...rest] = command;
    const result: SpawnSyncReturns<string> = spawnSync(
      bin as string,
      [...rest, "--version"],
      { encoding: "utf8", cwd: tmpdir() },
    );
    if (result.status === 0 && result.stdout.trim() === wanted) return command;
  }
  throw new Error(
    `pnpm ${wanted}을 찾지 못했습니다. Node 26의 pnpm 또는 corepack이 PATH에 있어야 합니다.`,
  );
}

function run(
  command: string,
  args: readonly string[],
  cwd: string,
): Promise<number> {
  return new Promise((done) => {
    const child = spawn(command, args, { cwd, stdio: "inherit" });
    child.on("error", (error) => {
      console.error(String(error));
      done(1);
    });
    child.on("exit", (code, signal) => done(code ?? (signal ? 1 : 0)));
  });
}

async function main(argv: readonly string[]): Promise<number> {
  const parsed = parseArgs(argv);
  if (typeof parsed === "string") {
    console.error(parsed);
    console.error(
      "쓰는 법: node scripts/clean-check/check.ts [--ref <커밋>] [--keep]",
    );
    return 2;
  }
  const major = Number(process.versions.node.split(".")[0]);
  if (major !== 26) {
    console.error(
      `Node 26에서 돌려 주세요 (지금 ${process.versions.node}). nvm use 26`,
    );
    return 2;
  }

  if (parsed.here) {
    const steps = CHECK_STEPS.filter(
      (step) => parsed.only === null || step.dir === parsed.only,
    );
    return (await runSteps(
      REPO_ROOT,
      steps,
      `지금 폴더${parsed.only === null ? "" : ` (${parsed.only})`}`,
    ))
      ? 0
      : 1;
  }

  // 테스트 잠금 안이 아니면 잠금을 잡고 자신을 다시 부른다.
  if (process.env[HELD_ENV] === undefined) {
    return run(
      process.execPath,
      [
        join(REPO_ROOT, "scripts", "test-lock.ts"),
        process.execPath,
        fileURLToPath(import.meta.url),
        ...argv,
      ],
      REPO_ROOT,
    );
  }

  const sha = git(["rev-parse", "--verify", `${parsed.ref}^{commit}`]);
  const short = sha.slice(0, 7);
  const pnpm = findPnpm();
  const base = mkdtempSync(join(tmpdir(), `jipbap-clean-check-${short}-`));
  const worktree = join(base, "repo");
  const stampBefore = mainTreeStamp();

  let cleaned = false;
  const cleanUp = () => {
    if (cleaned || parsed.keep) return;
    cleaned = true;
    spawnSync("git", ["worktree", "remove", "--force", worktree], {
      cwd: REPO_ROOT,
    });
    rmSync(base, { recursive: true, force: true });
    spawnSync("git", ["worktree", "prune"], { cwd: REPO_ROOT });
  };
  process.once("exit", cleanUp);
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    process.once(signal, () => {
      cleanUp();
      process.exit(1);
    });
  }

  console.log(`[표준 검사] ${short} → ${worktree}`);
  git(["worktree", "add", "--detach", worktree, sha]);

  const preexisting = findPreexistingNodeModules(worktree);
  if (preexisting.length > 0) {
    console.error(
      `[표준 검사] 멈춤: 설치 전인데 node_modules가 있습니다 (다른 곳의 것을 붙이지 마세요):\n  ${preexisting.join("\n  ")}`,
    );
    return 1;
  }

  const [pnpmBin, ...pnpmArgs] = pnpm;
  const installed = await run(
    pnpmBin as string,
    [...pnpmArgs, "install", "--frozen-lockfile"],
    worktree,
  );
  if (installed !== 0) {
    console.error("[표준 검사] 멈춤: worktree 안 설치가 실패했습니다.");
    return 1;
  }
  const foreign = findForeignLinks(worktree);
  if (foreign.length > 0) {
    console.error(
      `[표준 검사] 멈춤: worktree 밖을 가리키거나 끊어진 링크가 ${foreign.length}개 있습니다:\n  ${foreign.slice(0, 10).join("\n  ")}`,
    );
    return 1;
  }
  if (mainTreeStamp() !== stampBefore) {
    console.error(
      "[표준 검사] 멈춤: 검사 도중 메인 트리의 node_modules(.modules.yaml)가 바뀌었습니다. 리더십에 보고하세요.",
    );
    return 1;
  }

  const passed = await runSteps(worktree, CHECK_STEPS, short);
  const mainTreeChanged = mainTreeStamp() !== stampBefore;
  if (mainTreeChanged) {
    console.log(
      "  실패  메인 트리 node_modules가 검사 도중 바뀌었습니다. 리더십에 보고하세요.",
    );
  }
  if (parsed.keep) console.log(`  worktree를 남겼습니다: ${worktree}`);
  return passed && !mainTreeChanged ? 0 : 1;
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
