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
  leaveQueue,
  leaveQueueOf,
  listTickets,
  queueDirOf,
  readOwner,
  release,
  takeTicket,
  tryAcquire,
  waitingAhead,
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

describe("대기열 (FIFO)", () => {
  it("번호표는 온 순서대로 1, 2, 3이고, 버린 뒤에도 남은 번호보다 큰 번호가 나온다", () => {
    const a = takeTicket(lockPath, owner(101));
    const b = takeTicket(lockPath, owner(202));
    const c = takeTicket(lockPath, owner(303));
    expect([a.number, b.number, c.number]).toEqual([1, 2, 3]);
    expect(readOwner(b.path)?.pid).toBe(202);
    leaveQueue(b);
    expect(takeTicket(lockPath, owner(404)).number).toBe(4);
    expect(listTickets(lockPath).map((ticket) => ticket.number)).toEqual([
      1, 3, 4,
    ]);
  });

  it("앞에 살아 있는 사람이 있으면 내 차례가 아니다. 죽은 사람과 읽을 수 없는 번호표는 치운다", () => {
    const first = takeTicket(lockPath, owner(101));
    const dead = takeTicket(lockPath, owner(202));
    writeFileSync(`${queueDirOf(lockPath)}/000000000003.ticket`, "{깨짐");
    const mine = takeTicket(lockPath, owner(404));
    expect(mine.number).toBe(4);

    const alive = aliveOnly(101, 404);
    expect(waitingAhead(lockPath, mine, alive).map((w) => w.pid)).toEqual([
      101,
    ]);
    // 죽은 202와 깨진 3번은 치워졌다
    expect(listTickets(lockPath).map((ticket) => ticket.number)).toEqual([
      1, 4,
    ]);
    expect(readOwner(dead.path)).toBeNull();
    leaveQueue(first);
    expect(waitingAhead(lockPath, mine, alive)).toEqual([]);
  });

  it("잠금을 이미 잡은 사람의 남은 번호표는 앞 사람으로 세지 않고 치우지도 않는다", () => {
    const alive = aliveOnly(101, 202);
    const holderTicket = takeTicket(lockPath, owner(101));
    // 101이 잠금을 잡았고, 아직 번호표를 버리기 전이다
    tryAcquire(lockPath, owner(101), alive);
    const mine = takeTicket(lockPath, owner(202));
    expect(waitingAhead(lockPath, mine, alive)).toEqual([]);
    expect(readOwner(holderTicket.path)?.pid).toBe(101);
    expect(tryAcquire(lockPath, owner(202), alive)).toEqual(owner(101));
  });

  it("leaveQueueOf는 그 pid의 번호표만 버린다", () => {
    takeTicket(lockPath, owner(101));
    takeTicket(lockPath, owner(202));
    leaveQueueOf(lockPath, 101);
    expect(
      listTickets(lockPath).map((ticket) => readOwner(ticket.path)?.pid),
    ).toEqual([202]);
  });

  it("잠금이 풀리면 먼저 온 사람이 잡는다. 늦게 온 사람이 더 자주 들여다봐도 앞지르지 못한다", async () => {
    const alive = aliveOnly(100, 201, 302);
    tryAcquire(lockPath, owner(100), alive);
    const order: number[] = [];
    const slowFirst = acquire(lockPath, owner(201), {
      log: () => {},
      pollMs: 40,
      alive,
    }).then(() => order.push(201));
    // 201이 번호표를 받은 뒤에 302가 온다
    await new Promise((resolve) => setTimeout(resolve, 20));
    const fastLater = acquire(lockPath, owner(302), {
      log: () => {},
      pollMs: 2,
      alive,
    }).then(() => order.push(302));
    await new Promise((resolve) => setTimeout(resolve, 30));

    release(lockPath, 100);
    await slowFirst;
    expect(readOwner(lockPath)?.pid).toBe(201);
    expect(order).toEqual([201]);
    // 302는 201이 풀 때까지 기다린다
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(order).toEqual([201]);
    release(lockPath, 201);
    await fastLater;
    expect(order).toEqual([201, 302]);
    // 잡은 사람은 번호표를 버렸다
    expect(listTickets(lockPath)).toEqual([]);
  });

  it("앞 사람을 기다리는 동안 몇 명이 앞에 있는지와 바로 앞 사람을 알린다", async () => {
    const alive = aliveOnly(100, 201, 302);
    tryAcquire(lockPath, owner(100), alive);
    const waitingFirst = acquire(lockPath, owner(201, "maestro test"), {
      log: () => {},
      pollMs: 5,
      alive,
    });
    await new Promise((resolve) => setTimeout(resolve, 15));
    const lines: string[] = [];
    const waitingSecond = acquire(lockPath, owner(302), {
      log: (line) => lines.push(line),
      pollMs: 5,
      alive,
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(lines).toEqual([
      expect.stringContaining(
        "먼저 온 1개가 끝날 때까지 차례를 기다립니다. 바로 앞: maestro test (pid 201",
      ),
    ]);
    release(lockPath, 100);
    await waitingFirst;
    release(lockPath, 201);
    await waitingSecond;
    expect(readOwner(lockPath)?.pid).toBe(302);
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

function queuedPids(): (number | undefined)[] {
  return listTickets(lockPath).map((ticket) => readOwner(ticket.path)?.pid);
}

/**
 * 대기열이 정확히 이 pid들의 번호표(번호순)가 될 때까지 기다린다.
 * 개수만 세면 안 된다: 잠금을 막 잡은 주인의 번호표가 잠깐 남아 있어서(acquire는 잡은 뒤에 버린다)
 * 맥이 바쁠 때 그 번호표를 기다리는 사람의 것으로 잘못 센다.
 */
async function waitUntilQueue(
  pids: (number | undefined)[],
  timeoutMs = 10_000,
) {
  const until = Date.now() + timeoutMs;
  while (JSON.stringify(queuedPids()) !== JSON.stringify(pids)) {
    if (Date.now() > until)
      throw new Error(
        `대기열이 [${pids.join(", ")}]가 되지 않았다: [${queuedPids().join(", ")}]`,
      );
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

  it("기다리는 실행 둘은 온 순서대로 돈다 (먼저 온 것이 먼저)", async () => {
    const holder = runLocked(["sh", "-c", "sleep 1"]);
    await waitUntilHeldBy(holder.child.pid);
    const early = runLocked(["sh", "-c", "echo early-ran"]);
    await waitUntilQueue([early.child.pid]);
    const late = runLocked(["sh", "-c", "echo late-ran"]);
    await waitUntilQueue([early.child.pid, late.child.pid]);
    const [, first, second] = await Promise.all([
      holder.done,
      early.done,
      late.done,
    ]);
    expect(first.code).toBe(0);
    expect(second.code).toBe(0);
    expect(first.endedAt).toBeLessThanOrEqual(second.endedAt);
    expect(second.output).toContain(
      "먼저 온 1개가 끝날 때까지 차례를 기다립니다",
    );
    expect(readOwner(lockPath)).toBeNull();
    expect(listTickets(lockPath)).toEqual([]);
  }, 20_000);

  it("기다리다 Ctrl+C로 끝나면 번호표가 남지 않는다", async () => {
    const holder = runLocked(["sleep", "3"]);
    await waitUntilHeldBy(holder.child.pid);
    const waiter = runLocked(["sh", "-c", "echo should-not-run"]);
    await waitUntilQueue([waiter.child.pid]);
    waiter.child.kill("SIGINT");
    await waiter.done;
    expect(listTickets(lockPath)).toEqual([]);
    holder.child.kill("SIGINT");
    await holder.done;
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
