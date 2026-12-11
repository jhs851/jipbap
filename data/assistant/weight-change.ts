import "server-only";

/**
 * 몸무게 변화를 묻는 말에 답하는 도구 (v3 묶음 바 B3-63, C-19, docs/api-v3.md 18장). 서버 전용이다.
 *
 * AI는 기간(from·to)만 넘기고, 서버가 그 사람의 몸무게 기록(직접·건강 앱)으로 변화를 계산해 **답 글을 짓는다**
 * (만드는 법 답 answer_recipe_steps와 같은 방식). AI에게 돌려주는 도구 결과에는 숫자도 기록도 없다.
 * 그래서 건강 앱 값과 문맥의 "직접 몸무게 기록 최신 10줄"보다 오래된 기록이 AI로 가지 않는다(api-v3 8.8, 팀 기본값 9).
 * 몸 정보 도구와 같은 동의 확인(bodyToolGate)을 거친다: ② 없음이면 턴 전체가 body_ai_consent_required, ① 없음이면 사유.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { and, eq, gte, isNotNull, lte } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../../db/database.ts";
import { weightRecords } from "../../db/schema.ts";
import type { UserId } from "../../domain/account.ts";
import {
  formatWeightChangeAnswer,
  type WeightChangePeriodError,
  weightChangeOf,
  weightChangePeriodOf,
} from "../../domain/weight-change.ts";

export const WEIGHT_CHANGE_TOOL_NAME = "answer_weight_change";

const WeightChangeInput = z
  .object({
    from: z.string().describe("기간의 첫날 YYYY-MM-DD (그날 포함)"),
    to: z
      .string()
      .describe("기간의 마지막 날 YYYY-MM-DD (그날 포함). 보통 오늘"),
  })
  .strict();

/** body_info를 알린 요청에만, 도구 목록 맨 뒤에 붙인다 (api-v3 8.7: 앞 도구들의 캐시 앞부분이 그대로). strict 아님. */
export function weightChangeTool(): Anthropic.Tool {
  return {
    name: WEIGHT_CHANGE_TOOL_NAME,
    description:
      "몸무게가 얼마나 변했는지(빠졌는지·늘었는지·지난번보다 어떤지) 묻는 말에 답한다. 기간만 정해 부르면 서버가 몸무게 기록(직접·건강 앱)으로 변화를 계산하고 답 글을 지어 사용자에게 보인다. 숫자는 AI에게 돌려주지 않는다. 문맥의 몸무게 기록으로 직접 빼서 answer_question으로 답하지 않는다(그 숫자는 답 검사에서 막힌다). 이 도구를 부른 뒤에는 answer_question을 부르지 않는다. from·to는 YYYY-MM-DD이고 둘 다 그날을 넣는다: '이번 달'은 이번 달 1일~오늘, '지난달'은 지난달 1일~지난달 마지막 날, '이번 주'는 이번 주 월요일~오늘, '지난주보다'는 지난주 월요일~오늘, '12월 1일부터'는 12월 1일~오늘, 'N주 동안'·'한 달 동안'은 오늘에서 그만큼 앞의 날~오늘. 기간을 알 수 없으면(예: '몸무게 얼마나 빠졌어?'만) ask_clarification으로 언제부터인지 묻는다. 결과가 invalid_input이면 기간을 고쳐 다시 부르거나 묻는다. 몸무게를 새로 기록해 달라는 말은 이 도구가 아니라 propose_record_weight다.",
    input_schema: zodOutputFormat(WeightChangeInput)
      .schema as Anthropic.Tool.InputSchema,
    // strict를 켜지 않는다: 요청 하나의 strict 도구는 20개까지이고 새 앱 목록이 이미 20개다(data/ai/tool-limits.ts, BUG-NA-1).
    // 받은 입력은 Zod로 다시 검사한다(틀리면 invalid_input을 AI에게 돌려준다, 설정 도구와 같다)
  };
}

export type WeightChangeToolResult =
  | {
      ok: true;
      /** 사용자에게 보일 답 글 (서버가 지음). AI에게는 보내지 않는다 */
      answer: string;
    }
  | WeightChangePeriodError;

/** 도구 하나를 푼다. 동의 확인은 부르는 쪽(proposal.ts)이 먼저 한다. today는 한국 날짜. */
export async function answerWeightChange(
  input: unknown,
  deps: { userId: UserId; today: string; db: Database },
): Promise<WeightChangeToolResult> {
  const parsed = WeightChangeInput.safeParse(input);
  const period = parsed.success
    ? weightChangePeriodOf(parsed.data.from, parsed.data.to, deps.today)
    : weightChangePeriodOf(null, null, deps.today);
  if (!period.ok) return period;
  const records = await deps.db
    .select({
      date: weightRecords.date,
      weightKg: weightRecords.weightKg,
      source: weightRecords.source,
    })
    .from(weightRecords)
    .where(
      and(
        eq(weightRecords.userId, deps.userId),
        isNotNull(weightRecords.weightKg),
        gte(weightRecords.date, period.from),
        lte(weightRecords.date, period.to),
      ),
    );
  return {
    ok: true,
    answer: formatWeightChangeAnswer(
      weightChangeOf(records, period.from, period.to),
      deps.today,
    ),
  };
}

/** AI에게 돌려주는 도구 결과 (숫자·날짜·기록 없음). */
export function weightChangeResultForAi(
  result: WeightChangeToolResult,
): string {
  return result.ok
    ? JSON.stringify({
        ok: true,
        shownToUserOnly: true,
        note: "서버가 계산한 답을 사용자에게 보였다. answer_question을 부르지 않고 끝낸다",
      })
    : JSON.stringify(result);
}
