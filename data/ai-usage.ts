import "server-only";

/**
 * AI 사용량 기록과 이번 달 합계 (v3 B3-14 4~6번, docs/v3-auth-design.md 2장).
 *
 * - recordAiUsage: Claude 호출 하나가 끝날 때마다 부른다(대화 입력·레시피 초안·일요일 판정, data/ai/*). 한 줄을 넣는다.
 *   기록이 실패해도 사용자의 요청은 실패시키지 않는다(서버 기록에 오류만 남긴다). AI 응답은 이미 받았고 비용도 이미 났다.
 * - 앱 안의 비용 경보는 두지 않는다 (2026-12-01 심바 결정: Anthropic Console의 비용 알림을 이미 받는다).
 * - 이번 달 = 한국 시각 1일 00:00부터 다음 달 1일 00:00 전까지 (kstMonthRange). 한도는 없다(R-5 3.3, 기록만).
 * - 사용자 id·이메일은 로그에 남기지 않는다.
 * - 말로 시키기 기록 (묶음 바 B3-76, api-v3 19.3): 요청 하나를 collectAiUsageIds로 감싸면, 그 안에서 남긴 줄의 번호가 모인다
 *   (AsyncLocalStorage 한 칸). AI 부르는 함수들의 모양은 그대로다. 감싸지 않은 호출은 지금과 같다.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { and, count, eq, gte, lt, type SQL, sql, sum } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { aiUsage } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  type AiTokenUsage,
  type AiUsageKind,
  approxUsdOf,
  kstMonthRange,
  kstYesterdayRange,
} from "../domain/ai-usage.ts";

/** now가 속한 한국 달의 호출만. */
function inMonthOf(now: Date): SQL | undefined {
  const { start, end } = kstMonthRange(now);
  return and(gte(aiUsage.calledAt, start), lt(aiUsage.calledAt, end));
}

/** 이번 달 한 사람의 호출 수와 대략 금액. */
export type MonthlyAiUsage = { calls: number; approxUsd: number };

/** 이번 달 사람마다의 호출 수와 대략 금액 (승인 화면의 사용자 목록, B3-14 5번). 호출이 없는 사람은 없다. */
export async function getMonthlyAiUsageByUser(
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<Map<string, MonthlyAiUsage>> {
  const rows = await db
    .select({
      userId: aiUsage.userId,
      calls: count(),
      approxUsd: sum(aiUsage.approxUsd).mapWith(Number),
    })
    .from(aiUsage)
    .where(inMonthOf(now))
    .groupBy(aiUsage.userId);
  return new Map(
    rows.map((row) => [
      row.userId,
      { calls: row.calls, approxUsd: row.approxUsd ?? 0 },
    ]),
  );
}

/** 지금 요청의 ai_usage 줄 번호 모음 (말로 시키기 기록이 있는 요청에서만 있다). */
const usageIdCollector = new AsyncLocalStorage<number[]>();

/** fn 안에서 recordAiUsage가 넣은 줄 번호를 ids에 더한다 (B3-76 10번: 도구 왕복·초안·새 메뉴 판정 포함). */
export function collectAiUsageIds<T>(
  ids: number[],
  fn: () => Promise<T>,
): Promise<T> {
  return usageIdCollector.run(ids, fn);
}

/** Claude 호출 하나를 기록한다. 실패해도 던지지 않는다. */
export async function recordAiUsage(
  input: {
    userId: UserId;
    kind: AiUsageKind;
    model: string;
    usage: AiTokenUsage;
  },
  db?: Database,
  now: Date = new Date(),
): Promise<void> {
  try {
    const inserted = await (db ?? getDb())
      .insert(aiUsage)
      .values({
        userId: input.userId,
        calledAt: now,
        kind: input.kind,
        model: input.model,
        inputTokens: input.usage.input_tokens,
        outputTokens: input.usage.output_tokens,
        cacheWriteTokens: input.usage.cache_creation_input_tokens ?? 0,
        cacheReadTokens: input.usage.cache_read_input_tokens ?? 0,
        approxUsd: approxUsdOf(input.usage),
      })
      .returning({ id: aiUsage.id });
    usageIdCollector.getStore()?.push(...inserted.map((row) => row.id));
  } catch (error) {
    console.error("[AI 사용량] 기록하지 못했습니다", error);
  }
}

/**
 * 어제(한국 날짜) 대화 턴 호출(kind assistant_turn, 대화의 2턴째부터) 수와 그 가운데 캐시를 하나도 읽지 않은 호출 수 (R-1 감시, api-v3 8.4).
 * 매일 정리가 서버 기록에 한 줄로 남긴다. 사람별로 나누지 않는다.
 */
export async function countConversationCacheMisses(
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<{ calls: number; misses: number }> {
  const { start, end } = kstYesterdayRange(now);
  const [row] = await db
    .select({
      calls: count(),
      misses: sum(
        sql`case when ${aiUsage.cacheReadTokens} = 0 then 1 else 0 end`,
      ).mapWith(Number),
    })
    .from(aiUsage)
    .where(
      and(
        eq(aiUsage.kind, "assistant_turn"),
        gte(aiUsage.calledAt, start),
        lt(aiUsage.calledAt, end),
      ),
    );
  return { calls: row?.calls ?? 0, misses: row?.misses ?? 0 };
}
