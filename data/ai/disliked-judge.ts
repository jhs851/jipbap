import "server-only";

/**
 * 일요일 초안의 싫어하는 재료 판정 (B2-15 6번, v2 Q32, docs/api-v2.md 10.4·13장). AI가 자유 문장을 해석한다.
 *
 * - 넣는 것: 설정의 싫어하는 재료 문장과 활성 레시피(이름, 재료 이름). 받는 것: 문장에 걸리는 레시피 id 목록.
 * - 구조화 출력(output_config.format, JSON 스키마)으로 받는다. 받은 id 중 넘기지 않은 id는 버린다.
 * - 거절(stop_reason "refusal"), 형식이 맞지 않는 답, 호출 실패는 모두 "판정 실패"다. 그때 초안은 빼지 않고 만든다
 *   (2026-11-29 심바 결정 172행). 실패는 식단에 judge_failed로 남아 앱이 알린다 (B2-15 9번, data/sunday-draft.ts).
 * - 분류 한 번이라 effort는 low로 둔다 (Sonnet 5.5는 생각을 `disabled`로 끌 수 없고 깊이를 effort로 정한다. 기본값이 high라 직접 적는다).
 *
 * 판정 규칙(프롬프트)과 결과 검사는 askModel을 바꿔 끼워 AI 없이 테스트한다 (data/ai/disliked-judge.test.ts).
 * 실제 Claude API 호출은 심바가 키를 넣은 뒤 확인한다.
 */
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { UserId } from "../../domain/account.ts";
import type {
  DislikedJudgeRecipe,
  DislikedRecipeJudge,
} from "../../domain/sunday-draft.ts";
import { recordAiUsage } from "../ai-usage.ts";
import { AI_MODEL, getClaudeClient, logAiUsage } from "./claude.ts";

/** 모델이 돌려줄 답의 모양. */
const JudgmentSchema = z.object({
  excludedRecipeIds: z.array(z.number().int()),
});
type Judgment = z.infer<typeof JudgmentSchema>;

/** 모델 호출 하나. 거절이나 형식 오류면 null이다. */
export type AskJudgeModel = (request: {
  system: string;
  prompt: string;
}) => Promise<Judgment | null>;

/** 판정 지시 (시스템 프롬프트). 짧아서 캐시 최소 길이에 못 미치므로 캐시를 걸지 않는다 (주 한 번 호출). */
export const DISLIKED_JUDGE_SYSTEM = [
  "너는 집밥 식단 앱의 재료 판정기다.",
  "사용자가 적은 '싫어하는 재료' 문장과 레시피 목록(레시피마다 재료 이름)을 받는다.",
  "문장에 따르면 사용자가 싫어하는 재료가 하나라도 들어 있는 레시피의 id를 excludedRecipeIds에 넣는다.",
  "문장이 예외로 적은 재료(예: '~를 제외한', '~는 예외')는 싫어하는 재료가 아니다.",
  "문장이 분명히 가리키지 않는 재료로는 빼지 않는다. 애매하면 빼지 않는다.",
  "레시피 목록에 없는 id는 넣지 않는다. 뺄 레시피가 없으면 빈 배열을 돌려준다.",
].join("\n");

export function buildDislikedJudgePrompt(input: {
  dislikedText: string;
  recipes: readonly DislikedJudgeRecipe[];
}): string {
  const lines = input.recipes.map(
    (recipe) =>
      `- id ${recipe.id}: ${recipe.name} (재료: ${recipe.ingredientNames.join(", ")})`,
  );
  return [
    `싫어하는 재료 문장: ${input.dislikedText}`,
    "",
    "레시피 목록:",
    ...lines,
  ].join("\n");
}

/** 판정기를 만든다. 실제 Claude는 askClaudeJudgeFor(그 사람)를 넘긴다. */
export function createDislikedRecipeJudge(
  askModel: AskJudgeModel,
): DislikedRecipeJudge {
  return async (input) => {
    const judgment = await askModel({
      system: DISLIKED_JUDGE_SYSTEM,
      prompt: buildDislikedJudgePrompt(input),
    });
    if (judgment === null) return { ok: false };
    const known = new Set(input.recipes.map((recipe) => recipe.id));
    return {
      ok: true,
      excludedRecipeIds: [...new Set(judgment.excludedRecipeIds)].filter((id) =>
        known.has(id),
      ),
    };
  };
}

/**
 * 그 사람 몫의 Claude API 호출 (구조화 출력). 거절이나 형식 오류면 null, 호출 실패는 예외다.
 * 호출마다 그 사람의 AI 사용량을 남긴다 (B3-14 4번, 일요일 판정 포함).
 */
export const askClaudeJudgeFor =
  (userId: UserId): AskJudgeModel =>
  async ({ system, prompt }) => {
    const response = await getClaudeClient().messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      output_config: {
        effort: "low",
        format: zodOutputFormat(JudgmentSchema),
      },
      system,
      messages: [{ role: "user", content: prompt }],
    });
    logAiUsage("일요일 싫은 재료 판정", response.usage);
    await recordAiUsage({
      userId,
      kind: "sunday_judge",
      model: AI_MODEL,
      usage: response.usage,
    });
    if (response.stop_reason === "refusal") return null;
    return response.parsed_output ?? null;
  };
