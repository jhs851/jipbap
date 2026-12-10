/**
 * 테스트 실행 잠금 (docs/decisions.md 2026-11-29 "테스트 충돌 … 공용 잠금").
 *
 * 쿠팡 확장 E2E(`pnpm --filter extension e2e`, Playwright: 앱 3100·PGlite 54329 고정)와 앱 E2E(`pnpm --filter mobile e2e`, Maestro: 시뮬레이터 하나와 같은 3100·54329)는
 * 같은 포트·기기를 써서 둘 이상의 역할이 동시에 돌리면 서로 깨진다. 그래서 둘 다 이 스크립트로 감싸 **잠금 하나**를 잡고 돈다.
 *
 *   node scripts/test-lock.ts <명령> [인자...]      (루트에서는 `pnpm test:lock <명령> …`)
 *
 * - 잠금이 비어 있으면 잡고 명령을 돌린다. 명령이 끝나면(성공·실패·Ctrl+C 모두) 푼다.
 * - 누가 잡고 있으면 "누가(명령, pid, 시작 시각) 잡고 있다"를 한 줄 출력하고, 풀릴 때까지 기다렸다가 돈다.
 * - **기다리는 사람은 온 순서대로 잡는다 (FIFO).** 기다리기 시작할 때 대기열(잠금 파일 옆 `<잠금>.queue/`)에 번호표를 받고,
 *   자기보다 앞 번호의 살아 있는 사람이 없을 때만 잠금을 잡아 본다. 그래서 늦게 온 실행이 먼저 잡아 오래 기다린 실행이 밀리는 일이 없다.
 *   번호표도 잠금처럼 hard link로 원자적으로 만든다. 죽은 프로세스의 번호표는 다음 사람이 치운다.
 * - 잡은 프로세스가 죽어 남은 잠금(pid가 살아 있지 않음)은 자동으로 치운다.
 * - 잠금 안에서 다시 이 스크립트를 부르면(예: `pnpm test:lock zsh` 안에서 `pnpm --filter mobile e2e`) 기다리지 않고 그대로 돈다.
 *   잡은 프로세스가 자식에게 환경 변수 JIPBAP_TEST_LOCK_PID로 자기 pid를 넘기고, 잠금 파일의 pid와 같을 때만 통과시킨다.
 * - 잠금 파일은 저장소 밖, 이 맥 사용자의 임시 폴더(os.tmpdir())에 둔다. 포트·시뮬레이터는 맥 전체에 하나라서
 *   다른 작업 폴더(git worktree)에서 돌려도 같은 잠금을 본다. git에는 들어가지 않는다.
 * - Node 내장 모듈만 쓴다. 고정 E2E DB 주소 안전장치(db/e2e/local-target.ts)는 건드리지 않는다.
 */
import { type ChildProcess, spawn } from "node:child_process";
import {
  linkSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

/** 잠금 파일 하나. 이 맥의 모든 집밥 E2E가 같은 파일을 본다. */
export const DEFAULT_LOCK_PATH = join(tmpdir(), "jipbap-test.lock");

/** 잠금을 잡은 프로세스가 자식에게 넘기는 환경 변수. 값은 잡은 프로세스의 pid. */
export const HELD_ENV = "JIPBAP_TEST_LOCK_PID";

/** 잠금 파일에 적는 것: 누가 잡았는지. */
export type LockOwner = {
  pid: number;
  command: string;
  startedAt: string;
  cwd: string;
};

type Alive = (pid: number) => boolean;

/** 기다리는 동안 다시 보는 간격. */
const DEFAULT_POLL_MS = 2_000;

export function isProcessAlive(pid: number): boolean {
  try {
    // 신호 0은 아무것도 보내지 않고 "있는지"만 본다. 다른 사용자의 프로세스면 EPERM이다 (살아 있음).
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

export function readOwner(lockPath: string): LockOwner | null {
  let text: string;
  try {
    text = readFileSync(lockPath, "utf8");
  } catch {
    return null;
  }
  try {
    const parsed = JSON.parse(text) as Partial<LockOwner>;
    return typeof parsed.pid === "number" ? (parsed as LockOwner) : null;
  } catch {
    return null;
  }
}

/**
 * 잠금을 한 번 잡아 본다. 잡았으면 null, 남이 잡고 있으면 그 주인을 돌려준다.
 *
 * 내용을 다 쓴 임시 파일을 잠금 이름으로 hard link 한다. link는 이미 있으면 EEXIST로 실패하는 원자적 동작이라
 * 두 프로세스가 동시에 잡는 일이 없고, 남이 "쓰다 만 빈 잠금 파일"을 보는 일도 없다.
 * 주인의 pid가 죽어 있거나 내용을 읽을 수 없는 파일이면 치우고 다시 잡는다.
 */
export function tryAcquire(
  lockPath: string,
  owner: LockOwner,
  alive: Alive = isProcessAlive,
): LockOwner | null {
  const draft = `${lockPath}.${owner.pid}.tmp`;
  writeFileSync(draft, JSON.stringify(owner));
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        linkSync(draft, lockPath);
        return null;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      }
      const current = readOwner(lockPath);
      if (current !== null && alive(current.pid)) return current;
      removeIfUnchanged(lockPath, current);
    }
    const current = readOwner(lockPath);
    if (current === null) {
      throw new Error(`테스트 잠금을 잡지 못했습니다: ${lockPath}`);
    }
    return current;
  } finally {
    unlinkSync(draft);
  }
}

/** 죽은 주인의 잠금을 치운다. 그 사이 다른 프로세스가 새로 잡았으면(내용이 바뀜) 건드리지 않는다. */
function removeIfUnchanged(lockPath: string, stale: LockOwner | null): void {
  const now = readOwner(lockPath);
  if (now?.pid === stale?.pid && now?.startedAt === stale?.startedAt) {
    rmSync(lockPath, { force: true });
  }
}

/** 내가 잡은 잠금만 푼다 (남의 잠금을 지우지 않는다). */
export function release(lockPath: string, pid: number): void {
  if (readOwner(lockPath)?.pid === pid) rmSync(lockPath, { force: true });
}

/**
 * 이미 잠금 안에서 도는 중인지. 부모가 넘긴 pid가 지금 잠금 파일의 주인이고 살아 있을 때만 그렇다.
 * 환경 변수만 남고 잠금이 풀린 경우(예: 잠금을 잡았던 셸이 끝남)는 다시 잡는다.
 */
export function isInsideHeldLock(
  lockPath: string,
  env: Readonly<Record<string, string | undefined>>,
  alive: Alive = isProcessAlive,
): boolean {
  const held = Number(env[HELD_ENV]);
  if (!Number.isInteger(held) || held <= 0) return false;
  const owner = readOwner(lockPath);
  return owner?.pid === held && alive(held);
}

export function describeOwner(owner: LockOwner): string {
  return `${owner.command} (pid ${owner.pid}, ${owner.startedAt} 시작, ${owner.cwd})`;
}

// ── 대기열 (FIFO) ──────────────────────────────────────────────────────────────

/** 대기열 폴더. 잠금 파일 옆에 둔다 (같은 임시 폴더라 같은 잠금을 보는 모든 실행이 같은 대기열을 본다). */
export function queueDirOf(lockPath: string): string {
  return `${lockPath}.queue`;
}

/** 번호표. 번호가 작을수록 먼저 왔다. */
export type Ticket = { number: number; path: string };

const TICKET_DIGITS = 12;
const TICKET_NAME = /^(\d{12})\.ticket$/;

function ticketPath(queueDir: string, number: number): string {
  return join(
    queueDir,
    `${String(number).padStart(TICKET_DIGITS, "0")}.ticket`,
  );
}

/** 대기열의 번호표들 (번호순). */
export function listTickets(lockPath: string): Ticket[] {
  const queueDir = queueDirOf(lockPath);
  let names: string[];
  try {
    names = readdirSync(queueDir);
  } catch {
    return [];
  }
  return names
    .flatMap((name) => {
      const match = TICKET_NAME.exec(name);
      return match === null
        ? []
        : [{ number: Number(match[1]), path: join(queueDir, name) }];
    })
    .sort((a, b) => a.number - b.number);
}

/**
 * 번호표를 받는다: 지금 대기열의 가장 큰 번호 + 1. 내용을 다 쓴 임시 파일을 그 번호 이름으로 hard link 해서
 * 두 사람이 같은 번호를 받지 않고(EEXIST면 다음 번호), 남이 "쓰다 만 번호표"를 보는 일도 없다.
 */
export function takeTicket(lockPath: string, owner: LockOwner): Ticket {
  const queueDir = queueDirOf(lockPath);
  mkdirSync(queueDir, { recursive: true });
  const draft = join(queueDir, `.${owner.pid}.draft`);
  writeFileSync(draft, JSON.stringify(owner));
  try {
    for (;;) {
      const number = (listTickets(lockPath).at(-1)?.number ?? 0) + 1;
      const path = ticketPath(queueDir, number);
      try {
        linkSync(draft, path);
        return { number, path };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      }
    }
  } finally {
    unlinkSync(draft);
  }
}

/** 내 번호표를 버린다 (잠금을 잡았거나 그만 기다릴 때). */
export function leaveQueue(ticket: Ticket): void {
  rmSync(ticket.path, { force: true });
}

/** 그 pid의 번호표를 모두 버린다. 끝날 때(신호로 process.exit 포함) 부른다. */
export function leaveQueueOf(lockPath: string, pid: number): void {
  for (const ticket of listTickets(lockPath)) {
    if (readOwner(ticket.path)?.pid === pid) leaveQueue(ticket);
  }
}

/**
 * 내 앞에서 기다리는 살아 있는 사람들. 비었으면 내 차례다.
 * 앞 번호표의 주인이 죽었거나 읽을 수 없으면 치운다 (그 사이 바뀌지 않았을 때만).
 * 잠금을 이미 잡은 사람의 번호표는 세지 않는다: acquire는 잠금을 잡은 **다음에** 번호표를 버리므로
 * 그 사이(맥이 바쁘면 길어진다) 잠금 주인의 번호표가 잠깐 남는다. 그 사람은 기다리는 중이 아니다.
 */
export function waitingAhead(
  lockPath: string,
  ticket: Ticket,
  alive: Alive = isProcessAlive,
): LockOwner[] {
  const ahead: LockOwner[] = [];
  const holderPid = readOwner(lockPath)?.pid;
  for (const other of listTickets(lockPath)) {
    if (other.number >= ticket.number) break;
    const waiter = readOwner(other.path);
    if (waiter !== null && waiter.pid === holderPid && alive(waiter.pid)) {
      continue;
    }
    if (waiter !== null && alive(waiter.pid)) {
      ahead.push(waiter);
      continue;
    }
    removeIfUnchanged(other.path, waiter);
  }
  return ahead;
}

/**
 * 잠금을 잡을 때까지 기다린다. 온 순서대로다: 번호표를 받고, 앞 사람이 없을 때만 잠금을 잡아 본다.
 * 기다리는 상대(잠금 주인 또는 앞 사람)가 바뀔 때마다 한 줄 알린다. 잡으면(또는 오류로 그만두면) 번호표를 버린다.
 */
export async function acquire(
  lockPath: string,
  owner: LockOwner,
  options: {
    log?: (line: string) => void;
    pollMs?: number;
    alive?: Alive;
  } = {},
): Promise<void> {
  const log = options.log ?? console.log;
  const pollMs = options.pollMs ?? DEFAULT_POLL_MS;
  let announced: string | null = null;
  const ticket = takeTicket(lockPath, owner);
  try {
    for (;;) {
      const ahead = waitingAhead(lockPath, ticket, options.alive);
      let line: string;
      if (ahead.length === 0) {
        const holder = tryAcquire(lockPath, owner, options.alive);
        if (holder === null) return;
        line = `[테스트 잠금] 다른 테스트가 끝날 때까지 기다립니다: ${describeOwner(holder)}`;
      } else {
        line = `[테스트 잠금] 먼저 온 ${ahead.length}개가 끝날 때까지 차례를 기다립니다. 바로 앞: ${describeOwner(ahead[ahead.length - 1])}`;
      }
      if (line !== announced) {
        log(line);
        announced = line;
      }
      await sleep(pollMs);
    }
  } finally {
    leaveQueue(ticket);
  }
}

function formatStartedAt(date: Date): string {
  return date.toLocaleString("sv-SE", { timeZone: "Asia/Seoul" });
}

const SIGNAL_EXIT_CODES: Record<string, number> = {
  SIGHUP: 129,
  SIGINT: 130,
  SIGTERM: 143,
};

/**
 * 신호(Ctrl+C 등)를 처음부터 끝까지 한 곳에서 받는다. 단계마다 처리기를 갈아 끼우면 그 사이에 온 신호가
 * 기본 동작(바로 종료)으로 처리돼 잠금이 남는다 (잠금을 잡은 직후·자식을 띄우기 직전에 Ctrl+C).
 * - 자식이 돌고 있으면 자식에게 넘기고, 자식이 끝나기를 기다린다 (그 뒤 잠금을 푼다).
 * - 아직 자식이 없으면(기다리는 중, 잡은 직후) 바로 끝낸다. "exit" 처리기가 내 잠금이면 푼다.
 */
function handleSignals(getChild: () => ChildProcess | null): void {
  const onSignal = (signal: NodeJS.Signals) => {
    const child = getChild();
    if (
      child !== null &&
      child.exitCode === null &&
      child.signalCode === null
    ) {
      child.kill(signal);
      return;
    }
    process.exit(SIGNAL_EXIT_CODES[signal] ?? 1);
  };
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
    process.on(signal, onSignal);
  }
}

/** 명령을 자식 프로세스로 돌리고 종료 코드를 돌려준다. */
function runChild(
  command: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
  onSpawn: (child: ChildProcess) => void,
): Promise<number> {
  const child = spawn(command, args, { stdio: "inherit", env });
  onSpawn(child);
  return new Promise<number>((resolve) => {
    child.on("error", (error) => {
      console.error(
        `[테스트 잠금] 명령을 시작하지 못했습니다: ${command} (${error.message})`,
      );
      resolve(127);
    });
    child.on("exit", (code, signal) => {
      if (code !== null) resolve(code);
      else resolve(signal === null ? 1 : (SIGNAL_EXIT_CODES[signal] ?? 1));
    });
  });
}

async function main(argv: readonly string[]): Promise<number> {
  const [command, ...args] = argv;
  if (command === undefined) {
    console.error("쓰는 법: node scripts/test-lock.ts <명령> [인자...]");
    return 2;
  }
  const lockPath = process.env.JIPBAP_TEST_LOCK_PATH ?? DEFAULT_LOCK_PATH;

  let child: ChildProcess | null = null;
  handleSignals(() => child);
  const track = (spawned: ChildProcess) => {
    child = spawned;
  };

  if (isInsideHeldLock(lockPath, process.env)) {
    return runChild(command, args, process.env, track);
  }

  const owner: LockOwner = {
    pid: process.pid,
    command: [command, ...args].join(" "),
    startedAt: formatStartedAt(new Date()),
    cwd: process.cwd(),
  };

  // 어떻게 끝나도(정상 종료, 오류, 신호로 process.exit) 내 잠금이면 푼다. 잡기 전에 걸어 둔다:
  // 남의 잠금은 release가 건드리지 않는다. SIGKILL로 죽으면 다음 사람이 죽은 pid를 보고 치운다.
  process.once("exit", () => {
    release(lockPath, process.pid);
    // 기다리다 Ctrl+C로 끝나면 번호표가 남는다. 남기지 않는다 (남아도 죽은 pid라 다음 사람이 치운다)
    leaveQueueOf(lockPath, process.pid);
  });
  await acquire(lockPath, owner);
  console.log(`[테스트 잠금] 잡았습니다: ${owner.command}`);

  return runChild(
    command,
    args,
    { ...process.env, [HELD_ENV]: String(process.pid) },
    track,
  );
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
