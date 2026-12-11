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
  // 손으로 만든 레시피의 싫어하는 재료 검사 (v3 B3-28)
  "disliked_check",
  // 대화의 2턴째부터 (v3 B3-38, api-v3 8.4). 첫 문장은 대화가 될지 모르므로 assistant
  "assistant_turn",
  // 포장지 영양성분표 사진 판독 (v3 묶음 바 B3-70, api-v3 15장). 마이그레이션 0047이 DB 검사 조건에 더한다
  "photo_read",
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

const DAY_MS = 24 * 60 * 60 * 1000;

/** now의 한국 날짜 전날: [어제 00:00, 오늘 00:00) (한국 시각, UTC 시각으로). 매일 정리의 "어제" (B3-38 캐시 감시). */
export function kstYesterdayRange(now: Date): { start: Date; end: Date } {
  const kst = new Date(now.getTime() + KST_OFFSET_MS);
  const end = new Date(
    Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate()) -
      KST_OFFSET_MS,
  );
  return { start: new Date(end.getTime() - DAY_MS), end };
}

/** 캐시 안 걸린 비율 (정수 %, 호출이 없으면 0). */
export function cacheMissPercent(calls: number, misses: number): number {
  return calls === 0 ? 0 : Math.round((misses / calls) * 100);
}
