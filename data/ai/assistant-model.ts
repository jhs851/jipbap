import "server-only";

/**
 * T1 대화 입력의 Claude 호출 하나 (B2-19, docs/api-v2.md 10.7·13.6). 서버 전용이다.
 *
 * - 모델은 AI_MODEL(Sonnet 5.5) 하나. 도구는 strict, tool_choice는 기본(auto). Sonnet 5.5는 강제 도구 선택을 받지 않는다.
 * - 생각(thinking)은 끌 수 없고 깊이는 effort로 정한다. 비용 추정(13.2)과 같은 medium으로 둔다.
 * - 지시문과 도구 정의는 늘 같아서 프롬프트 캐시의 앞부분이 된다 (지시문 끝에 cache_control).
 * - 응답 내용(content)은 고치지 않고 다음 요청에 되돌려 보낸다 (생각 블록 포함).
 * - AI 서비스 오류와 키 없음은 AssistantModelError로 바꾼다 (화면은 "기존 화면으로 하세요" 문구, D2-12 2번).
 * - 로그에는 사용 토큰 수만 남긴다. 문장과 응답은 남기지 않는다. 호출마다 그 사람의 AI 사용량을 남긴다 (B3-14, data/ai-usage.ts).
 * - 2026-11-30 기준 실제 호출로 확인하지 않았다 (밤사이 실제 호출 금지, 심바 결정). 아침에 로컬 개발용 키로 확인한다.
 */
import Anthropic from "@anthropic-ai/sdk";
import { recordAiUsage } from "../ai-usage.ts";
import {
  type AskAssistantModel,
  AssistantModelError,
} from "../assistant/proposal.ts";
import { AI_MODEL, getClaudeClient, hasAiKey, logAiUsage } from "./claude.ts";

/** 응답 하나의 상한 (13.3). */
const MAX_TOKENS = 16_000;

export const askClaudeAssistant: AskAssistantModel = async ({
  userId,
  system,
  tools,
  messages,
}) => {
  if (!hasAiKey()) {
    console.warn("[AI] 대화 입력: ANTHROPIC_API_KEY가 없어 부르지 않음");
    throw new AssistantModelError("ANTHROPIC_API_KEY가 없다");
  }
  let response: Anthropic.Message;
  try {
    response = await getClaudeClient().messages.create({
      model: AI_MODEL,
      max_tokens: MAX_TOKENS,
      output_config: { effort: "medium" },
      system: [
        { type: "text", text: system, cache_control: { type: "ephemeral" } },
      ],
      tools,
      messages,
    });
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      console.warn(`[AI] 대화 입력: AI 서비스 오류 ${error.status ?? "연결"}`);
      throw new AssistantModelError(error.message);
    }
    throw error;
  }
  logAiUsage("대화 입력", response.usage);
  await recordAiUsage({
    userId,
    kind: "assistant",
    model: AI_MODEL,
    usage: response.usage,
  });
  return {
    stopReason: response.stop_reason,
    content: response.content,
    toolUses: response.content.flatMap((block) =>
      block.type === "tool_use"
        ? [{ id: block.id, name: block.name, input: block.input }]
        : [],
    ),
  };
};
