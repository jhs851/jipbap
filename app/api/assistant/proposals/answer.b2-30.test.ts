import { beforeEach, describe, expect, it, vi } from "vitest";
import { unlockKeyOf } from "../../../../data/ai-lock-key.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../data/testing/route-test-database.ts";
import { jsonRequest } from "../../_shared/testing/route-request.ts";

// B2-30 8번과 답의 API 모양: 실제 route.ts의 POST를 부른다. AI 호출(askClaudeAssistant)은 가짜로 바꿔 끼운다 (실제 호출 없음).

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

const askModel = vi.hoisted(() => vi.fn());
vi.mock("../../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: askModel,
}));

const { POST } = await import("./route.ts");

const CODE = "test-code-abcdefghijklmnopqrstuvwx";
const TODAY = "2026-12-06";
const NEXT_WEEK = "2026-12-07";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const DAYS: WeekDays = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "연어 구이 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  fri: ["두부 김치찌개 + 밥", "셰이크 2스쿱 + 사과", "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
};

const test = setUpRouteTestDatabase({ today: TODAY });

beforeEach(() => {
  askModel.mockReset();
  vi.stubEnv("AI_LOCK_CODE", CODE);
});

const QUESTION = {
  text: "목요일 저녁 뭐야?",
  viewedWeek: NEXT_WEEK,
  selectedDay: null,
};

function send(body: unknown, authorization: string) {
  return POST(
    jsonRequest("POST", "/api/assistant/proposals", body, {
      Authorization: authorization,
    }),
  );
}

function toolReply(name: string, input: Record<string, unknown>) {
  const use = { id: `tool-${name}`, name, input };
  return {
    stopReason: "tool_use",
    content: [{ type: "tool_use", ...use }],
    toolUses: [use],
  };
}

describe("B2-30 8번: 잠금을 풀지 않은 질문", () => {
  it.each([
    ["값 없음", ""],
    ["틀린 값", "Bearer 0000"],
  ])("%s → 403 ai_locked이고 AI는 불리지 않는다", async (_label, value) => {
    const response = await send(QUESTION, value);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, reason: "ai_locked" });
    expect(askModel).not.toHaveBeenCalled();
  });
});

describe("B2-30: 답의 API 모양", () => {
  it("잠금을 푼 질문은 200으로 proposal.answer가 오고 할 일 목록은 비어 있다. AI 호출은 2번이다", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    askModel
      .mockResolvedValueOnce(
        toolReply("read_week_plan", { weekStart: NEXT_WEEK }),
      )
      .mockResolvedValueOnce(
        toolReply("answer_question", {
          text: "목요일(12월 10일) 저녁은 닭가슴살 스테이크 + 밥이에요.",
        }),
      );

    const response = await send(QUESTION, `Bearer ${unlockKeyOf(CODE)}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      proposal: {
        lines: [],
        notes: [],
        answer: "목요일(12월 10일) 저녁은 닭가슴살 스테이크 + 밥이에요.",
      },
    });
    expect(askModel).toHaveBeenCalledTimes(2);
    // 도구 목록에 읽기 도구와 답 도구가 있다
    const tools = askModel.mock.calls[0]?.[0].tools.map(
      (tool: { name: string }) => tool.name,
    );
    expect(tools).toEqual(
      expect.arrayContaining([
        "read_week_plan",
        "read_shopping_list",
        "read_recipes",
        "read_meal_ratings",
        "read_remembered_meals",
        "read_settings",
        "answer_question",
      ]),
    );
  });
});
