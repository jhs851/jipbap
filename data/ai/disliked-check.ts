import "server-only";

/**
 * 손으로 만든 레시피의 싫어하는 재료 검사의 AI 부분 (v3 B3-28). 일요일 초안 판정(disliked-judge.ts)과 같은 방식이다.
 *
 * - 넣는 것: 설정의 싫어하는 재료 문장과 레시피의 재료 이름 목록. 받는 것: 문장에 걸리는 재료 이름 목록.
 * - 구조화 출력으로 받는다. 넘기지 않은 이름은 버린다(폼의 재료 이름 그대로만 돌려준다, design-v3 43장 다른 역할에게).
 * - 거절·형식 오류는 null(판정 실패), 호출 실패·시간 초과는 예외다. 호출마다 그 사람의 AI 사용량을 남긴다 (B3-28 6번).
 * - 규칙(프롬프트)과 결과 검사는 askModel을 바꿔 끼워 AI 없이 테스트한다. 실제 호출 확인은 QA3-02 때 한 번에 한다 (리더십).
 */
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { UserId } from "../../domain/account.ts";
import { DISLIKED_CHECK_TIMEOUT_MS } from "../../domain/disliked-check.ts";
import { recordAiUsage } from "../ai-usage.ts";
import { AI_MODEL, getClaudeClient, logAiUsage } from "./claude.ts";

const CheckSchema = z.object({
  dislikedIngredients: z.array(z.string()),
});
type Check = z.infer<typeof CheckSchema>;

export type AskDislikedCheckModel = (request: {
  system: string;
  prompt: string;
}) => Promise<Check | null>;

export const DISLIKED_CHECK_SYSTEM = [
  "너는 집밥 식단 앱의 재료 판정기다.",
  "사용자가 적은 '싫어하는 재료' 문장과 레시피 하나의 재료 이름 목록을 받는다.",
  "문장에 따르면 사용자가 싫어하는 재료를 dislikedIngredients에 재료 목록의 이름 그대로 넣는다.",
  "문장이 예외로 적은 재료(예: '~를 제외한', '~는 예외')는 싫어하는 재료가 아니다.",
  "문장이 분명히 가리키지 않는 재료는 넣지 않는다. 애매하면 넣지 않는다.",
  "재료 목록에 없는 이름은 넣지 않는다. 걸리는 재료가 없으면 빈 배열을 돌려준다.",
].join("\n");

export function buildDislikedCheckPrompt(input: {
  dislikedText: string;
  ingredientNames: readonly string[];
}): string {
  return [
    `싫어하는 재료 문장: ${input.dislikedText}`,
    "",
    "재료 목록:",
    ...input.ingredientNames.map((name) => `- ${name}`),
  ].join("\n");
}

/** 판정 하나: 걸린 재료 이름(넘긴 이름 가운데, 가나다순) 또는 판정 실패(null). 예외는 부르는 쪽이 실패로 본다. */
export async function checkDislikedIngredients(
  askModel: AskDislikedCheckModel,
  input: { dislikedText: string; ingredientNames: readonly string[] },
): Promise<string[] | null> {
  const check = await askModel({
    system: DISLIKED_CHECK_SYSTEM,
    prompt: buildDislikedCheckPrompt(input),
  });
  if (check === null) return null;
  const known = new Set(input.ingredientNames);
  return [...new Set(check.dislikedIngredients)]
    .filter((name) => known.has(name))
    .sort((a, b) => a.localeCompare(b, "ko"));
}

/** 그 사람 몫의 실제 Claude 호출. 시간 한도는 DISLIKED_CHECK_TIMEOUT_MS. */
export const askClaudeDislikedCheckFor =
  (userId: UserId): AskDislikedCheckModel =>
  async ({ system, prompt }) => {
    const response = await getClaudeClient().messages.parse(
      {
        model: AI_MODEL,
        max_tokens: 4000,
        output_config: {
          effort: "low",
          format: zodOutputFormat(CheckSchema),
        },
        system,
        messages: [{ role: "user", content: prompt }],
      },
      { timeout: DISLIKED_CHECK_TIMEOUT_MS, maxRetries: 0 },
    );
    logAiUsage("레시피 싫은 재료 검사", response.usage);
    await recordAiUsage({
      userId,
      kind: "disliked_check",
      model: AI_MODEL,
      usage: response.usage,
    });
    if (response.stop_reason === "refusal") return null;
    return response.parsed_output ?? null;
  };
