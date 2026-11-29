import "server-only";

/**
 * AI 잠금 풀기 (B2-16 1·7번, docs/api-v2.md 9.1·9.3). 서버 전용이다.
 *
 * - 맞는 코드면 unlockKey를 돌려준다 (ai-lock-key.ts). 틀리면 wrong_code.
 * - 틀린 시도는 시각만 ai_unlock_failures에 남긴다. 최근 10분 동안 10번 틀렸으면 그 뒤로는 맞는 코드도
 *   too_many_attempts로 거절하고(기록도 더하지 않는다), 가장 오래된 실패가 10분을 넘기면 다시 받는다.
 *   IP별이 아니라 전체로 센다 (사용자 1명, IP를 바꾸는 시도에도 상한이 고정된다). 이미 푼 기기의 AI 사용은 막지 않는다.
 * - 여러 요청이 동시에 와도 세기와 기록이 섞이지 않게 트랜잭션 안에서 잠금(advisory lock)을 건다.
 * - 로그에는 틀림/맞음/제한만 남기고 받은 코드는 남기지 않는다.
 * - 테스트는 db에 메모리 DB를, overrides에 지금 시각과 환경 변수를 넘긴다.
 */
import { lt, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { aiUnlockFailures } from "../db/schema.ts";
import {
  AI_UNLOCK_MAX_FAILURES,
  AI_UNLOCK_WINDOW_MINUTES,
  type UnlockAiResult,
} from "../domain/ai-lock.ts";
import { isServerCode, readServerCode, unlockKeyOf } from "./ai-lock-key.ts";

/** 잠금 풀기를 한 줄로 세우는 잠금 번호 (data/week-store.ts 7001, data/recipes.ts 7002와 겹치지 않는다). */
const AI_UNLOCK_LOCK = 7003;

export type UnlockAiOverrides = {
  /** 지금 시각. 생략하면 서버 시계다. */
  now?: Date;
  /** 환경 변수. 생략하면 process.env다. */
  env?: NodeJS.ProcessEnv;
};

/**
 * 코드로 AI 잠금을 푼다. input은 { code }다. 코드가 글자가 아니면 틀린 코드로 센다.
 * 서버에 코드(AI_LOCK_CODE)가 없거나 비어 있으면 설정 실수다: 어떤 코드로도 풀지 않고 not_configured로 거절한다.
 * 틀린 시도로 세지 않고(DB에 닿지 않는다), 로그에 경고 한 줄을 남긴다 (B2-16 8번. 전에는 500이었다).
 */
export async function unlockAi(
  input: unknown,
  db: Database = getDb(),
  overrides: UnlockAiOverrides = {},
): Promise<UnlockAiResult> {
  const env = overrides.env ?? process.env;
  const now = overrides.now ?? new Date();
  const code = readServerCode(env);
  if (code === null) {
    console.warn(
      "[AI 잠금] 잠금 풀기: 서버에 AI_LOCK_CODE가 없거나 비어 있어 풀 수 없음",
    );
    return { ok: false, reason: "not_configured" };
  }
  const received = (input as { code?: unknown } | null)?.code;
  const windowStart = new Date(
    now.getTime() - AI_UNLOCK_WINDOW_MINUTES * 60_000,
  );

  const result = await db.transaction(async (tx): Promise<UnlockAiResult> => {
    await tx.execute(sql`select pg_advisory_xact_lock(${AI_UNLOCK_LOCK})`);
    // 창 밖으로 나간 기록은 더 볼 일이 없다
    await tx
      .delete(aiUnlockFailures)
      .where(lt(aiUnlockFailures.failedAt, windowStart));
    const [row] = await tx
      .select({ failures: sql<number>`count(*)::int` })
      .from(aiUnlockFailures);
    if ((row?.failures ?? 0) >= AI_UNLOCK_MAX_FAILURES) {
      return { ok: false, reason: "too_many_attempts" };
    }
    if (typeof received === "string" && isServerCode(received, env)) {
      return { ok: true, unlockKey: unlockKeyOf(code) };
    }
    await tx.insert(aiUnlockFailures).values({ failedAt: now });
    return { ok: false, reason: "wrong_code" };
  });

  console.info(
    `[AI 잠금] 잠금 풀기: ${result.ok ? "맞음" : result.reason === "wrong_code" ? "틀림" : "제한"}`,
  );
  return result;
}
