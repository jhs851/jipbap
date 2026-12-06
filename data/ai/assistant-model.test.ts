import Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { UserId } from "../../domain/account.ts";
import { AssistantModelError } from "../assistant/proposal.ts";

// B2-19: 대화 입력의 Claude 호출 모양. 실제 API는 부르지 않는다 (SDK의 messages.create를 가짜로 바꾼다).

const create = vi.hoisted(() => vi.fn());
vi.mock("./claude.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./claude.ts")>();
  return {
    ...actual,
    getClaudeClient: () => ({ messages: { create } }),
    logAiUsage: vi.fn(),
  };
});

const recordAiUsage = vi.hoisted(() => vi.fn());
vi.mock("../ai-usage.ts", () => ({ recordAiUsage }));

const { askClaudeAssistant } = await import("./assistant-model.ts");

const REQUEST = {
  userId: "user-x" as UserId,
  system: "지시문",
  tools: [
    {
      name: "propose_confirm_week",
      description: "확정",
      input_schema: { type: "object" as const, properties: {} },
      strict: true,
    },
  ],
  messages: [{ role: "user" as const, content: "문맥\n\n문장: 확정" }],
};

afterEach(() => {
  create.mockReset();
  recordAiUsage.mockReset();
  vi.unstubAllEnvs();
});

describe("askClaudeAssistant", () => {
  it("Sonnet 5.5, effort medium, max_tokens 16,000, 지시문 캐시로 부르고 도구 부르기를 꺼내 준다", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    const content = [
      { type: "thinking", thinking: "", signature: "sig" },
      {
        type: "tool_use",
        id: "toolu_1",
        name: "propose_confirm_week",
        input: { weekStart: "2026-12-07" },
      },
    ];
    create.mockResolvedValue({
      stop_reason: "tool_use",
      content,
      usage: { input_tokens: 10, output_tokens: 5 },
    });

    const reply = await askClaudeAssistant(REQUEST);

    expect(create).toHaveBeenCalledWith({
      model: "claude-sonnet-5-5",
      max_tokens: 16_000,
      output_config: { effort: "medium" },
      system: [
        { type: "text", text: "지시문", cache_control: { type: "ephemeral" } },
      ],
      tools: REQUEST.tools,
      messages: REQUEST.messages,
    });
    expect(reply).toEqual({
      stopReason: "tool_use",
      // 다음 요청에 그대로 되돌려 보낸다 (생각 블록 포함)
      content,
      toolUses: [
        {
          id: "toolu_1",
          name: "propose_confirm_week",
          input: { weekStart: "2026-12-07" },
        },
      ],
    });
    // B3-14 4번: 호출마다 그 사람의 사용량을 남긴다
    expect(recordAiUsage).toHaveBeenCalledWith({
      userId: "user-x",
      kind: "assistant",
      model: "claude-sonnet-5-5",
      usage: { input_tokens: 10, output_tokens: 5 },
    });
  });

  it("키가 없으면 부르지 않고 AssistantModelError다", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(askClaudeAssistant(REQUEST)).rejects.toBeInstanceOf(
      AssistantModelError,
    );
    expect(create).not.toHaveBeenCalled();
    expect(recordAiUsage).not.toHaveBeenCalled();
  });

  it("AI 서비스 오류(SDK의 APIError)는 AssistantModelError로 바꾸고, 그 밖의 예외는 그대로 던진다", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    create.mockRejectedValueOnce(
      new Anthropic.APIError(529, undefined, "overloaded", undefined),
    );
    await expect(askClaudeAssistant(REQUEST)).rejects.toBeInstanceOf(
      AssistantModelError,
    );

    create.mockRejectedValueOnce(new TypeError("버그"));
    await expect(askClaudeAssistant(REQUEST)).rejects.toBeInstanceOf(TypeError);
  });

  it("대화의 2턴째부터(usageKind assistant_turn, B3-38): 마지막 메시지 끝에 캐시 표시를 붙이고 사용량을 assistant_turn으로 남긴다. 받은 메시지는 고치지 않는다", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    create.mockResolvedValue({
      stop_reason: "end_turn",
      content: [],
      usage: { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 0 },
    });
    const messages = [
      { role: "user" as const, content: "문맥\n\n문장: 다음 주 외식" },
      { role: "assistant" as const, content: "무슨 요일이요?" },
      { role: "user" as const, content: "문장: 목요일" },
    ];
    const copy = structuredClone(messages);

    await askClaudeAssistant({
      ...REQUEST,
      messages,
      usageKind: "assistant_turn",
    });

    expect(create.mock.calls[0]?.[0].messages).toEqual([
      messages[0],
      messages[1],
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "문장: 목요일",
            cache_control: { type: "ephemeral" },
          },
        ],
      },
    ]);
    expect(messages).toEqual(copy);
    expect(recordAiUsage).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "assistant_turn" }),
    );
  });
});
