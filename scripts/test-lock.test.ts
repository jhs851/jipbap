import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  acquire,
  HELD_ENV,
  isInsideHeldLock,
  type LockOwner,
  readOwner,
  release,
  tryAcquire,
} from "./test-lock.ts";

const SCRIPT = new URL("./test-lock.ts", import.meta.url).pathname;

function owner(pid: number, command = "playwright test"): LockOwner {
  return { pid, command, startedAt: "2026-11-29 22:40:00", cwd: "/repo" };
}

let dir: string;
let lockPath: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "jipbap-lock-test-"));
  lockPath = join(dir, "test.lock");
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const aliveOnly =
  (...pids: number[]) =>
  (pid: number) =>
    pids.includes(pid);

describe("tryAcquire", () => {
  it("비어 있으면 잡고 주인 정보를 파일에 쓴다", () => {
    expect(tryAcquire(lockPath, owner(101), aliveOnly(101))).toBeNull();
    expect(readOwner(lockPath)).toEqual(owner(101));
  });

  it("살아 있는 주인이 있으면 잡지 않고 그 주인을 돌려준다", () => {
    tryAcquire(lockPath, owner(101), aliveOnly(101, 202));
    const holder = tryAcquire(
      lockPath,
      owner(202, "maestro test .maestro"),
      aliveOnly(101, 202),
    );
    expect(holder).toEqual(owner(101));
    expect(readOwner(lockPath)?.pid).toBe(101);
  });

  it("주인 pid가 죽었으면 남은 잠금을 치우고 잡는다", () => {
    tryAcquire(lockPath, owner(101), aliveOnly(101));
    expect(tryAcquire(lockPath, owner(202), aliveOnly(202))).toBeNull();
    expect(readOwner(lockPath)?.pid).toBe(202);
  });

  it("읽을 수 없는 잠금 파일(깨진 내용)은 치우고 잡는다", () => {
    writeFileSync(lockPath, "{");
    expect(tryAcquire(lockPath, owner(202), aliveOnly(202))).toBeNull();
    expect(readOwner(lockPath)?.pid).toBe(202);
  });
});

describe("release", () => {
  it("내 잠금만 푼다", () => {
    tryAcquire(lockPath, owner(101), aliveOnly(101));
    release(lockPath, 202);
    expect(readOwner(lockPath)?.pid).toBe(101);
    release(lockPath, 101);
    expect(readOwner(lockPath)).toBeNull();
  });
});

describe("isInsideHeldLock", () => {
  it("부모가 넘긴 pid가 지금 잠금의 살아 있는 주인이면 잠금 안이다", () => {
    tryAcquire(lockPath, owner(101), aliveOnly(101));
    expect(
      isInsideHeldLock(lockPath, { [HELD_ENV]: "101" }, aliveOnly(101)),
    ).toBe(true);
  });

  it("다른 pid, 죽은 pid, 값 없음, 잠금 없음이면 잠금 밖이다", () => {
    expect(
      isInsideHeldLock(lockPath, { [HELD_ENV]: "101" }, aliveOnly(101)),
    ).toBe(false);
    tryAcquire(lockPath, owner(101), aliveOnly(101));
    expect(
      isInsideHeldLock(lockPath, { [HELD_ENV]: "202" }, aliveOnly(101, 202)),
    ).toBe(false);
    expect(isInsideHeldLock(lockPath, { [HELD_ENV]: "101" }, aliveOnly())).toBe(
      false,
    );
    expect(isInsideHeldLock(lockPath, {}, aliveOnly(101))).toBe(false);
  });
});

describe("acquire", () => {
  it("주인이 풀 때까지 기다리고, 기다린다는 말은 주인마다 한 번만 한다", async () => {
    const alive = aliveOnly(101, 202);
    tryAcquire(lockPath, owner(101), alive);
    const lines: string[] = [];
    const waiting = acquire(lockPath, owner(202), {
      log: (line) => lines.push(line),
      pollMs: 10,
      alive,
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(readOwner(lockPath)?.pid).toBe(101);
    release(lockPath, 101);
    await waiting;
    expect(readOwner(lockPath)?.pid).toBe(202);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("playwright test (pid 101");
  });
});

type Run = { code: number | null; output: string; endedAt: number };

function runLocked(command: string[]) {
  const child = spawn(process.execPath, [SCRIPT, ...command], {
    env: { ...process.env, JIPBAP_TEST_LOCK_PATH: lockPath },
  });
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  const done = new Promise<Run>((resolve) => {
    child.on("exit", (code) => resolve({ code, output, endedAt: Date.now() }));
  });
  return { child, done };
}

/** 그 pid가 잠금을 잡을 때까지 기다린다 (고정 시간 대신. 맥이 바쁠 때 node가 늦게 떠도 순서가 바뀌지 않게). */
async function waitUntilHeldBy(pid: number | undefined, timeoutMs = 10_000) {
  const until = Date.now() + timeoutMs;
  while (readOwner(lockPath)?.pid !== pid) {
    if (Date.now() > until) throw new Error(`잠금을 잡지 못했다: pid ${pid}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe("명령 감싸기 (실제 프로세스)", () => {
  it("두 번째 명령은 첫 번째가 끝난 뒤에 돌고, 끝나면 잠금이 풀린다", async () => {
    const first = runLocked(["sh", "-c", "sleep 1; echo first-done"]);
    await waitUntilHeldBy(first.child.pid);
    const second = runLocked(["sh", "-c", "echo second-ran"]);
    const [a, b] = await Promise.all([first.done, second.done]);
    expect(a.code).toBe(0);
    expect(b.code).toBe(0);
    expect(b.output).toContain("다른 테스트가 끝날 때까지 기다립니다");
    expect(b.output).toContain("sh -c sleep 1; echo first-done");
    expect(b.endedAt).toBeGreaterThanOrEqual(a.endedAt);
    expect(readOwner(lockPath)).toBeNull();
  }, 15_000);

  it("실패한 명령의 종료 코드를 그대로 돌려주고 잠금을 푼다", async () => {
    const run = runLocked(["sh", "-c", "exit 3"]);
    expect((await run.done).code).toBe(3);
    expect(readOwner(lockPath)).toBeNull();
  });

  it("SIGINT(Ctrl+C)로 끝나도 잠금을 푼다", async () => {
    const run = runLocked(["sleep", "5"]);
    await waitUntilHeldBy(run.child.pid);
    run.child.kill("SIGINT");
    await run.done;
    expect(readOwner(lockPath)).toBeNull();
  });

  it("기다리는 중에 Ctrl+C면 그냥 끝나고, 앞 사람의 잠금은 그대로다", async () => {
    const holder = runLocked(["sleep", "3"]);
    await waitUntilHeldBy(holder.child.pid);
    const waiter = runLocked(["sh", "-c", "echo should-not-run"]);
    // 기다린다는 줄이 나올 때까지 (잠금을 못 잡고 기다리는 중)
    const until = Date.now() + 10_000;
    let output = "";
    waiter.child.stdout.on("data", (chunk) => {
      output += chunk;
    });
    while (!output.includes("기다립니다") && Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    waiter.child.kill("SIGINT");
    const result = await waiter.done;

    expect(result.code).toBe(130);
    expect(result.output).not.toContain("should-not-run");
    expect(readOwner(lockPath)?.pid).toBe(holder.child.pid);
    holder.child.kill("SIGINT");
    await holder.done;
    expect(readOwner(lockPath)).toBeNull();
  }, 15_000);

  it("잠금 안에서 다시 감싸면 기다리지 않고 바로 돈다", async () => {
    const nested = `node ${SCRIPT} sh -c 'echo nested-ran'`;
    const run = runLocked(["sh", "-c", nested]);
    const result = await run.done;
    expect(result.code).toBe(0);
    expect(result.output).toContain("nested-ran");
    expect(result.output).not.toContain("기다립니다");
  }, 15_000);
});
