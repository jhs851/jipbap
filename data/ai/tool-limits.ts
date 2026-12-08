import type Anthropic from "@anthropic-ai/sdk";

/**
 * Claude Messages API가 요청 하나의 도구 목록에 거는 strict 한도. 넘으면 400(invalid_request_error)이고 대화가 ai_failed가 된다.
 * - strict 도구 수 20개까지 (BUG-NA-1, 2026-12-08 실제 호출의 400 "Too many strict tools (21)").
 * - strict 도구 전체의 null·union 항목 16개까지 (2026-11-30 실제 호출의 400 "too many parameters with union types").
 * 가짜 AI(e2e-ai-script.ts)와 단위 테스트가 같은 한도를 본다.
 */
export const MAX_STRICT_TOOLS = 20;
export const MAX_STRICT_UNION_PARAMS = 16;

export type StrictToolCounts = { strictTools: number; unionParams: number };

/** 도구 목록의 strict 도구 수와 그 도구들의 null·union 항목 수. */
export function strictToolCounts(
  tools: readonly Anthropic.Tool[],
): StrictToolCounts {
  const strict = tools.filter((tool) => tool.strict === true);
  const unionParams = strict
    .flatMap((tool) => Object.values(tool.input_schema.properties ?? {}))
    .filter((property) => {
      const value = property as { anyOf?: unknown; type?: unknown };
      return Array.isArray(value.anyOf) || Array.isArray(value.type);
    }).length;
  return { strictTools: strict.length, unionParams };
}

/** 한도를 넘으면 API와 비슷한 오류 글, 넘지 않으면 null. */
export function strictToolLimitError(
  tools: readonly Anthropic.Tool[],
): string | null {
  const { strictTools, unionParams } = strictToolCounts(tools);
  if (strictTools > MAX_STRICT_TOOLS) {
    return `Too many strict tools (${strictTools}). The maximum number of strict tools supported is ${MAX_STRICT_TOOLS}.`;
  }
  if (unionParams > MAX_STRICT_UNION_PARAMS) {
    return `Too many parameters with union types (${unionParams}). The maximum is ${MAX_STRICT_UNION_PARAMS}.`;
  }
  return null;
}
