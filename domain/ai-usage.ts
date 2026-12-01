/**
 * AI 사용량의 값 규칙 (v3 B3-14, docs/v3-auth-design.md 2장 ai_usage, tickets-v3 B3-14). 순수 함수만 둔다.
 *
 * - 대략 금액: 응답의 토큰 수 × Claude Sonnet 5.5 가격표. 실제 청구는 Anthropic Console에서 본다.
 *   가격 출처: docs/api-v2.md 13.8 "공식 사양"(platform.claude.com 가격 페이지, 2026-11-30 확인).
 *   AI_MODEL(data/ai/claude.ts)을 바꾸면 이 표도 바꾼다.
 * - 이번 달: 한국 시각 매달 1일 00:00부터 (B3-14 5번). 한국은 서머타임이 없어 늘 UTC+9다.
 */

/** 호출이 어느 길인가. */
export const AI_USAGE_KINDS = [
  "assistant",
  "recipe_draft",
  "sunday_judge",
] as const;
export type AiUsageKind = (typeof AI_USAGE_KINDS)[number];

/** Anthropic 응답의 usage 가운데 금액에 쓰는 칸 (캐시 칸은 없을 수 있다). */
export type AiTokenUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};

/** Sonnet 5.5 가격, 100만 토큰당 달러 (입력, 출력, 캐시 쓰기 5분, 캐시 읽기). */
export const AI_PRICE_USD_PER_MTOK = {
  input: 2,
  output: 10,
  cacheWrite: 2.5,
  cacheRead: 0.1,
} as const;

/** 전체 사용자의 이번 달 대략 금액이 이 값을 넘으면 경보를 남긴다 (B3-14 6번, be 결정 팀 기본값). README에 적는다. */
export const AI_MONTHLY_ALERT_USD = 10;

/** 호출 하나의 대략 금액 (달러). */
export function approxUsdOf(usage: AiTokenUsage): number {
  const perToken = (pricePerMtok: number) => pricePerMtok / 1_000_000;
  return (
    usage.input_tokens * perToken(AI_PRICE_USD_PER_MTOK.input) +
    usage.output_tokens * perToken(AI_PRICE_USD_PER_MTOK.output) +
    (usage.cache_creation_input_tokens ?? 0) *
      perToken(AI_PRICE_USD_PER_MTOK.cacheWrite) +
    (usage.cache_read_input_tokens ?? 0) *
      perToken(AI_PRICE_USD_PER_MTOK.cacheRead)
  );
}

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** now가 속한 한국 달의 시작(그달 1일 00:00 한국 시각)을 UTC 시각으로. */
export function kstMonthStart(now: Date): Date {
  const kst = new Date(now.getTime() + KST_OFFSET_MS);
  return new Date(
    Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), 1) - KST_OFFSET_MS,
  );
}

/** now가 속한 한국 달: [그달 1일 00:00, 다음 달 1일 00:00) (한국 시각, UTC 시각으로). */
export function kstMonthRange(now: Date): { start: Date; end: Date } {
  const start = kstMonthStart(now);
  const kstStart = new Date(start.getTime() + KST_OFFSET_MS);
  const end = new Date(
    Date.UTC(kstStart.getUTCFullYear(), kstStart.getUTCMonth() + 1, 1) -
      KST_OFFSET_MS,
  );
  return { start, end };
}

/** 이번 달 합계가 이 호출로 경보 값을 처음 넘었는가 (넘기 전 합계 ≤ 경보 값 < 넘은 뒤 합계). */
export function crossesMonthlyAlert(
  totalBeforeUsd: number,
  totalAfterUsd: number,
  alertUsd: number = AI_MONTHLY_ALERT_USD,
): boolean {
  return totalBeforeUsd <= alertUsd && totalAfterUsd > alertUsd;
}
