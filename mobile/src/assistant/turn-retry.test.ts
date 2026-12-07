import { retryWhileInProgress } from "./turn-retry";

/** 시계를 손으로 움직이는 now와 간격 대기 (실제 타이머는 0ms로 돈다) */
function clock() {
  let time = 0;
  return {
    now: () => time,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

describe("retryWhileInProgress (design-v3 45.5)", () => {
  it("앞 요청이 끝나면 그 결과를 돌려주고, 요청마다 남은 시간만 준다", async () => {
    const time = clock();
    const results = ["turn_in_progress", "turn_in_progress", "ok"];
    const budgets: number[] = [];
    const outcome = await retryWhileInProgress(
      async (timeoutMs) => {
        budgets.push(timeoutMs);
        time.advance(1000);
        return results.shift() ?? "ok";
      },
      (result) => result === "turn_in_progress",
      {
        budgetMs: 60_000,
        intervalMs: 0,
        signal: new AbortController().signal,
        now: time.now,
      },
    );
    expect(outcome).toEqual({ kind: "done", result: "ok" });
    expect(budgets).toEqual([60_000, 59_000, 58_000]);
  });

  it("한도 안에 끝나지 않으면 expired", async () => {
    const time = clock();
    let attempts = 0;
    const outcome = await retryWhileInProgress(
      async () => {
        attempts += 1;
        time.advance(25_000);
        return "turn_in_progress";
      },
      () => true,
      {
        budgetMs: 60_000,
        intervalMs: 0,
        signal: new AbortController().signal,
        now: time.now,
      },
    );
    expect(outcome).toEqual({ kind: "expired" });
    expect(attempts).toBe(3);
  });

  it("다음 간격이 한도를 넘으면 기다리지 않고 expired", async () => {
    const time = clock();
    let attempts = 0;
    const outcome = await retryWhileInProgress(
      async () => {
        attempts += 1;
        time.advance(59_000);
        return "turn_in_progress";
      },
      () => true,
      {
        budgetMs: 60_000,
        intervalMs: 2000,
        signal: new AbortController().signal,
        now: time.now,
      },
    );
    expect(outcome).toEqual({ kind: "expired" });
    expect(attempts).toBe(1);
  });

  it("멈추면(시트를 닫음) stopped", async () => {
    const controller = new AbortController();
    const outcome = await retryWhileInProgress(
      async () => {
        controller.abort();
        return "turn_in_progress";
      },
      () => true,
      { budgetMs: 60_000, intervalMs: 2000, signal: controller.signal },
    );
    expect(outcome).toEqual({ kind: "stopped" });
  });
});
