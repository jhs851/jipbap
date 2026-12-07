/**
 * 대화의 `turn_in_progress`(같은 대화에 앞 요청이 아직 돎) 자동 다시 보내기 (design-v3 45.5, api-v3 8.4).
 * 같은 키로 `timeout.turnRetry` 간격마다 다시 보내고, 처음 보낸 때부터 한도(60초) 안에서만 되풀이한다.
 * 요청마다 남은 시간만 기다린다 (한 번의 요청이 한도를 넘지 않게).
 */
export type RetryOutcome<R> =
  | { kind: "done"; result: R }
  /** 한도 안에 앞 요청이 끝나지 않았다 */
  | { kind: "expired" }
  /** 부른 쪽이 멈췄다 (시트를 닫음) */
  | { kind: "stopped" };

type RetryOptions = {
  budgetMs: number;
  intervalMs: number;
  signal: AbortSignal;
  now?: () => number;
};

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done);
  });
}

export async function retryWhileInProgress<R>(
  attempt: (timeoutMs: number) => Promise<R>,
  inProgress: (result: R) => boolean,
  { budgetMs, intervalMs, signal, now = Date.now }: RetryOptions,
): Promise<RetryOutcome<R>> {
  const startedAt = now();
  for (;;) {
    const remaining = budgetMs - (now() - startedAt);
    if (remaining <= 0) return { kind: "expired" };
    const result = await attempt(remaining);
    if (signal.aborted) return { kind: "stopped" };
    if (!inProgress(result)) return { kind: "done", result };
    if (now() - startedAt + intervalMs >= budgetMs) return { kind: "expired" };
    await wait(intervalMs, signal);
    if (signal.aborted) return { kind: "stopped" };
  }
}
