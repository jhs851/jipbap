import "server-only";

/**
 * AI 사용량 기록과 이번 달 합계 (v3 B3-14 4~6번, docs/v3-auth-design.md 2장).
 *
 * - recordAiUsage: Claude 호출 하나가 끝날 때마다 부른다(대화 입력·레시피 초안·일요일 판정, data/ai/*). 한 줄을 넣는다.
 *   기록이 실패해도 사용자의 요청은 실패시키지 않는다(서버 기록에 오류만 남긴다). AI 응답은 이미 받았고 비용도 이미 났다.
 * - 전체 월 비용 경보: 넣은 뒤 모든 사용자의 이번 달 합계가 경보 값(domain/ai-usage.ts의 AI_MONTHLY_ALERT_USD)을
 *   처음 넘으면 서버 기록(Vercel 로그)에 `[AI 비용 경보]` 줄을 console.error로 남긴다. 받는 곳은 README.
 *   매일 DB 깨우기 예약 작업도 reportMonthlyAiCost로 이번 달 합계를 한 줄 남기고, 넘었으면 같은 경보를 다시 남긴다.
 * - 이번 달 = 한국 시각 1일 00:00부터 다음 달 1일 00:00 전까지 (kstMonthRange). 한도는 없다(R-5 3.3, 기록만).
 * - 사용자 id·이메일은 로그에 남기지 않는다.
 */
import { and, count, gte, lt, type SQL, sum } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { aiUsage } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  AI_MONTHLY_ALERT_USD,
  type AiTokenUsage,
  type AiUsageKind,
  approxUsdOf,
  crossesMonthlyAlert,
  kstMonthRange,
} from "../domain/ai-usage.ts";

/** now가 속한 한국 달의 호출만. */
function inMonthOf(now: Date): SQL | undefined {
  const { start, end } = kstMonthRange(now);
  return and(gte(aiUsage.calledAt, start), lt(aiUsage.calledAt, end));
}

/** 이번 달 한 사람의 호출 수와 대략 금액. */
export type MonthlyAiUsage = { calls: number; approxUsd: number };

function dollars(value: number): string {
  return `$${value.toFixed(2)}`;
}

/** 경보 줄. 금액은 소수 둘째 자리까지. */
function alertLine(totalUsd: number): string {
  return `[AI 비용 경보] 이번 달(한국 1일부터) 전체 AI 대략 금액 ${dollars(totalUsd)}가 경보 값 ${dollars(AI_MONTHLY_ALERT_USD)}를 넘었습니다. Anthropic Console에서 실제 청구를 확인하세요`;
}

/** 이번 달 전체 사용자의 대략 금액 합. */
export async function getMonthlyAiTotalUsd(
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<number> {
  const [row] = await db
    .select({ total: sum(aiUsage.approxUsd).mapWith(Number) })
    .from(aiUsage)
    .where(inMonthOf(now));
  return row?.total ?? 0;
}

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
    const database = db ?? getDb();
    const approxUsd = approxUsdOf(input.usage);
    const totalAfter = await database.transaction(async (tx) => {
      await tx.insert(aiUsage).values({
        userId: input.userId,
        calledAt: now,
        kind: input.kind,
        model: input.model,
        inputTokens: input.usage.input_tokens,
        outputTokens: input.usage.output_tokens,
        cacheWriteTokens: input.usage.cache_creation_input_tokens ?? 0,
        cacheReadTokens: input.usage.cache_read_input_tokens ?? 0,
        approxUsd,
      });
      return getMonthlyAiTotalUsd(tx, now);
    });
    if (crossesMonthlyAlert(totalAfter - approxUsd, totalAfter)) {
      console.error(alertLine(totalAfter));
    }
  } catch (error) {
    console.error("[AI 사용량] 기록하지 못했습니다", error);
  }
}

/**
 * 이번 달 전체 AI 대략 금액을 서버 기록에 한 줄 남기고, 경보 값을 넘었으면 경보 줄을 남긴다 (매일 DB 깨우기 예약 작업).
 * 넘는 순간의 경보를 놓쳤어도(기록 실패 등) 하루 안에 알 수 있게 한다. 합계를 돌려준다.
 */
export async function reportMonthlyAiCost(
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<number> {
  const total = await getMonthlyAiTotalUsd(db, now);
  console.info(
    `[AI 비용] 이번 달(한국 1일부터) 전체 AI 대략 금액 ${dollars(total)} (경보 값 ${dollars(AI_MONTHLY_ALERT_USD)})`,
  );
  if (total > AI_MONTHLY_ALERT_USD) console.error(alertLine(total));
  return total;
}
