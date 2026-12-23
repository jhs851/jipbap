import "server-only";

/**
 * 새 메뉴 추천의 싫어하는 재료 판정 (v3 묶음 바 B3-69 1번, docs/api-v3.md 14.4). 일요일 초안 판정(disliked-judge.ts)과 **같은 지시문**
 * (DISLIKED_JUDGE_SYSTEM)·같은 결과 검사(createDislikedRecipeJudge)를 쓰고, 레시피 대신 추천 후보(번호, 이름, 재료 이름)를 넣는다.
 *
 * - 호출마다 그 사람의 AI 사용량을 남긴다(B3-69 5번). 종류는 `disliked_check`다: 새 종류는 DB 검사 조건(ai_usage_kind_check)을
 *   바꾸는 마이그레이션이 필요해 묶음 바에서는 같은 "싫어하는 재료 판정" 종류에 넣는다(be 판단, api-v3 14.4).
 * - 대화를 기다리게 하므로 시간 한도는 레시피 폼 검사와 같은 8초, 다시 시도하지 않는다. 실패·거절·형식 오류는 판정 실패다.
 * - 키가 없으면(E2E 서버 포함, hasAiKey) 클라이언트를 만들지 않고 예외를 던진다 (C-34 후속). 다른 AI 길(assistant-model 등)과 같은 막이고,
 *   호출 실패와 같은 판정 실패라 사용자에게 보이는 추천은 그대로다(빼지 않음). 순환 import를 피하려 AssistantModelError가 아닌 Error다.
 */
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import type { UserId } from "../../domain/account.ts";
import { DISLIKED_CHECK_TIMEOUT_MS } from "../../domain/disliked-check.ts";
import { recordAiUsage } from "../ai-usage.ts";
import { AI_MODEL, getClaudeClient, hasAiKey, logAiUsage } from "./claude.ts";
import type { AskJudgeModel } from "./disliked-judge.ts";

const JudgmentSchema = z.object({
  excludedRecipeIds: z.array(z.number().int()),
});

/** 그 사람 몫의 실제 Claude 호출. 거절·형식 오류면 null, 호출 실패·시간 초과는 예외다. */
export const askClaudeMenuJudgeFor =
  (userId: UserId): AskJudgeModel =>
  async ({ system, prompt }) => {
    if (!hasAiKey()) {
      console.warn(
        "[AI] 새 메뉴 추천 싫은 재료 판정: ANTHROPIC_API_KEY가 없어 부르지 않음",
      );
      throw new Error("ANTHROPIC_API_KEY가 없다");
    }
    const response = await getClaudeClient().messages.parse(
      {
        model: AI_MODEL,
        max_tokens: 4000,
        output_config: {
          effort: "low",
          format: zodOutputFormat(JudgmentSchema),
        },
        system,
        messages: [{ role: "user", content: prompt }],
      },
      { timeout: DISLIKED_CHECK_TIMEOUT_MS, maxRetries: 0 },
    );
    logAiUsage("새 메뉴 추천 싫은 재료 판정", response.usage);
    await recordAiUsage({
      userId,
      kind: "disliked_check",
      model: AI_MODEL,
      usage: response.usage,
    });
    if (response.stop_reason === "refusal") return null;
    return response.parsed_output ?? null;
  };
