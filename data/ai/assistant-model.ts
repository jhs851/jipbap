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
 * - 대화의 2턴째부터(usageKind assistant_turn, B3-38): 사용량을 assistant_turn으로 남기고, 마지막 메시지의 마지막 블록에도 cache_control을 붙인다
 *   (앞 턴들이 다음 호출의 캐시 앞부분이 되게, api-v3 8.4). 캐시 표시는 지시문 1 + 마지막 메시지 1로 상한 4개 안이다.
 * - 2026-11-30 기준 실제 호출로 확인하지 않았다 (밤사이 실제 호출 금지, 심바 결정). 아침에 로컬 개발용 키로 확인한다.
 */
import Anthropic from "@anthropic-ai/sdk";
import { recordAiUsage } from "../ai-usage.ts";
import {
  type AskAssistantModel,
  AssistantModelError,
} from "../assistant/proposal.ts";
import {
  AI_MODEL,
  aiErrorDetailOf,
  getClaudeClient,
  hasAiKey,
  logAiUsage,
} from "./claude.ts";

/** 응답 하나의 상한 (13.3). */
const MAX_TOKENS = 16_000;

export const askClaudeAssistant: AskAssistantModel = async ({
  userId,
  system,
  tools,
  messages,
  usageKind,
}) => {
  if (!hasAiKey()) {
    console.warn("[AI] 대화 입력: ANTHROPIC_API_KEY가 없어 부르지 않음");
    throw new AssistantModelError("ANTHROPIC_API_KEY가 없다", "no_key");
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
      messages:
        usageKind === "assistant_turn"
          ? withLastMessageCached(messages)
          : messages,
    });
  } catch (error) {
    if (error instanceof Anthropic.APIError) {
      console.warn(`[AI] 대화 입력: AI 서비스 오류 ${error.status ?? "연결"}`);
      throw new AssistantModelError(error.message, aiErrorDetailOf(error));
    }
    throw error;
  }
  logAiUsage("대화 입력", response.usage);
  await recordAiUsage({
    userId,
    kind: usageKind ?? "assistant",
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

/**
 * 마지막 메시지의 마지막 블록에 cache_control을 붙인 사본 (Anthropic 프롬프트 캐시: 표시한 블록까지의 앞부분을 캐시한다).
 * 글자 하나로 된 내용은 text 블록으로 바꿔 붙인다. 받은 배열·메시지는 고치지 않는다.
 */
export function withLastMessageCached(
  messages: readonly Anthropic.MessageParam[],
): Anthropic.MessageParam[] {
  const last = messages.at(-1);
  // 대화 메시지는 user·assistant뿐이다 (system은 지시문 칸으로 따로 보낸다)
  if (last === undefined || last.role === "system") return [...messages];
  const blocks: Anthropic.ContentBlockParam[] =
    typeof last.content === "string"
      ? [{ type: "text", text: last.content }]
      : [...last.content];
  const tail = blocks.at(-1);
  if (tail === undefined) return [...messages];
  // 생각 블록에는 캐시 표시를 붙일 수 없다. 마지막 메시지는 사용자 문장이나 도구 결과라 생각 블록이 오지 않는다
  if (tail.type === "thinking" || tail.type === "redacted_thinking") {
    return [...messages];
  }
  blocks[blocks.length - 1] = {
    ...tail,
    cache_control: { type: "ephemeral" },
  };
  const cached: Anthropic.MessageParam = { role: last.role, content: blocks };
  return [...messages.slice(0, -1), cached];
}
