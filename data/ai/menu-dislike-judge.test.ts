import { afterEach, describe, expect, it, vi } from "vitest";
import type { UserId } from "../../domain/account.ts";

// C-34 후속: 새 메뉴 추천의 싫어하는 재료 판정도 키가 없으면(E2E 서버 포함) 클라이언트를 만들지 않는다.
// 실제 API는 부르지 않는다 (getClaudeClient를 가짜로 바꿔 만들었는지만 센다).

const parse = vi.hoisted(() => vi.fn());
const getClaudeClient = vi.hoisted(() =>
  vi.fn(() => ({ messages: { parse } })),
);
vi.mock("./claude.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./claude.ts")>();
  return { ...actual, getClaudeClient, logAiUsage: vi.fn() };
});

const recordAiUsage = vi.hoisted(() => vi.fn());
vi.mock("../ai-usage.ts", () => ({ recordAiUsage }));

const { askClaudeMenuJudgeFor } = await import("./menu-dislike-judge.ts");
const { createDislikedRecipeJudge } = await import("./disliked-judge.ts");

const USER = "user-x" as UserId;
const REQUEST = { system: "지시문", prompt: "판정해 줘" };

afterEach(() => {
  parse.mockReset();
  getClaudeClient.mockClear();
  recordAiUsage.mockReset();
  vi.unstubAllEnvs();
});

describe("askClaudeMenuJudgeFor 키 막이", () => {
  it("키가 없으면 클라이언트를 만들지 않고 예외(호출 실패와 같은 판정 실패), 사용량도 남기지 않는다", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(askClaudeMenuJudgeFor(USER)(REQUEST)).rejects.toThrow(
      "ANTHROPIC_API_KEY",
    );
    expect(getClaudeClient).not.toHaveBeenCalled();
    expect(parse).not.toHaveBeenCalled();
    expect(recordAiUsage).not.toHaveBeenCalled();
  });

  it("E2E 서버(오늘 고정)면 키가 있어도 클라이언트를 만들지 않는다", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("E2E_TODAY", "2026-12-08");
    vi.spyOn(console, "warn").mockImplementation(() => {});

    await expect(askClaudeMenuJudgeFor(USER)(REQUEST)).rejects.toThrow();
    expect(getClaudeClient).not.toHaveBeenCalled();
  });

  it("키가 없을 때 판정기는 호출 실패와 같은 예외를 받는다 (recommendNewMenus가 잡아 '빼지 않음')", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const judge = createDislikedRecipeJudge(askClaudeMenuJudgeFor(USER));

    await expect(
      judge({
        dislikedText: "버섯은 싫어",
        recipes: [
          {
            id: 1,
            name: "두부 버섯 덮밥",
            meal: "lunch_dinner",
            ingredientNames: ["두부"],
          },
        ],
      }),
    ).rejects.toThrow();
    expect(getClaudeClient).not.toHaveBeenCalled();
  });

  it("키가 있으면 지금처럼 부르고 사용량을 남긴다", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    parse.mockResolvedValue({
      stop_reason: "end_turn",
      parsed_output: { excludedRecipeIds: [2] },
      usage: { input_tokens: 10, output_tokens: 5 },
    });

    expect(await askClaudeMenuJudgeFor(USER)(REQUEST)).toEqual({
      excludedRecipeIds: [2],
    });
    expect(getClaudeClient).toHaveBeenCalledTimes(1);
    expect(parse).toHaveBeenCalledTimes(1);
    expect(recordAiUsage).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER, kind: "disliked_check" }),
    );
  });
});
