/**
 * 읽기 전용 역할로 기록 줄과 그 줄의 AI 사용량을 읽는다 (api-v3 19.8).
 * 조회도 접속 값 파일의 사람 번호로 거른다. DB 정책(reader-role.ts)과 함께 두 겹이다.
 */
import type { SqlClient } from "./reader-role.ts";

export type DownloadedUsage = {
  id: number;
  calledAt: Date;
  kind: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  approxUsd: string;
};

export type DownloadedLog = {
  id: number;
  createdAt: Date;
  path: string;
  entry: string;
  conversationId: number | null;
  turnNo: number | null;
  userText: string;
  context: unknown;
  steps: unknown;
  draft: unknown;
  reply: unknown;
  answerCheck: unknown;
  failure: string | null;
  failureDetail: string | null;
  durationMs: number;
  aiCalls: number;
  aiUsageIds: number[];
  promptRef: unknown;
  applyState: string | null;
  applyResult: unknown;
  appliedAt: Date | null;
  usages: DownloadedUsage[];
};

const asDate = (value: unknown): Date =>
  value instanceof Date ? value : new Date(String(value));
const asNumberOrNull = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);
const asStringOrNull = (value: unknown): string | null =>
  value === null || value === undefined ? null : String(value);

/** [start, end) 안에 남긴 그 사람의 기록 줄을 남긴 순서대로 읽는다. 읽기 전용 트랜잭션 하나. */
export async function readDownloadedLogs(
  client: SqlClient,
  input: { userId: string; start: Date; end: Date },
): Promise<DownloadedLog[]> {
  await client.query("begin read only");
  try {
    const { rows } = await client.query(
      `select id, created_at, path, entry, conversation_id, turn_no, user_text, context, steps, draft, reply,
              answer_check, failure, failure_detail, duration_ms, ai_calls, ai_usage_ids, prompt_ref,
              apply_state, apply_result, applied_at
         from public.assistant_logs
        where user_id = $1 and created_at >= $2 and created_at < $3
        order by created_at, id`,
      [input.userId, input.start.toISOString(), input.end.toISOString()],
    );
    const usageIds = [
      ...new Set(
        rows.flatMap((row) =>
          Array.isArray(row.ai_usage_ids) ? row.ai_usage_ids.map(Number) : [],
        ),
      ),
    ];
    const usageRows =
      usageIds.length === 0
        ? []
        : (
            await client.query(
              `select id, called_at, kind, model, input_tokens, output_tokens, cache_write_tokens,
                      cache_read_tokens, approx_usd
                 from public.ai_usage
                where user_id = $1 and id = any($2::int[])`,
              [input.userId, usageIds],
            )
          ).rows;
    await client.query("commit");

    const usages = new Map<number, DownloadedUsage>(
      usageRows.map((row) => [
        Number(row.id),
        {
          id: Number(row.id),
          calledAt: asDate(row.called_at),
          kind: String(row.kind),
          model: String(row.model),
          inputTokens: Number(row.input_tokens),
          outputTokens: Number(row.output_tokens),
          cacheWriteTokens: Number(row.cache_write_tokens),
          cacheReadTokens: Number(row.cache_read_tokens),
          approxUsd: String(row.approx_usd),
        },
      ]),
    );
    return rows.map((row) => {
      const aiUsageIds = Array.isArray(row.ai_usage_ids)
        ? row.ai_usage_ids.map(Number)
        : [];
      return {
        id: Number(row.id),
        createdAt: asDate(row.created_at),
        path: String(row.path),
        entry: String(row.entry),
        conversationId: asNumberOrNull(row.conversation_id),
        turnNo: asNumberOrNull(row.turn_no),
        userText: String(row.user_text),
        context: row.context,
        steps: row.steps,
        draft: row.draft,
        reply: row.reply,
        answerCheck: row.answer_check,
        failure: asStringOrNull(row.failure),
        failureDetail: asStringOrNull(row.failure_detail),
        durationMs: Number(row.duration_ms),
        aiCalls: Number(row.ai_calls),
        aiUsageIds,
        promptRef: row.prompt_ref,
        applyState: asStringOrNull(row.apply_state),
        applyResult: row.apply_result,
        appliedAt: row.applied_at === null ? null : asDate(row.applied_at),
        usages: aiUsageIds.flatMap((id) => {
          const usage = usages.get(id);
          return usage === undefined ? [] : [usage];
        }),
      };
    });
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}
