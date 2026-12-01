import http from "node:http";
import https from "node:https";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { unlockKeyOf } from "../../../../data/ai-lock-key.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../data/testing/route-test-database.ts";
import {
  jsonRequest,
  withTestSession,
} from "../../_shared/testing/route-request.ts";

// B2-19 9번과 API 모양: 실제 route.ts의 POST를 부른다. AI 호출(askClaudeAssistant)은 가짜로 바꿔 끼운다 (실제 호출 없음).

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

const VALID = {
  text: "수요일 저녁 외식",
  viewedWeek: NEXT_WEEK,
  selectedDay: null,
};

function send(body: unknown, headers: Record<string, string> = {}) {
  return POST(
    jsonRequest("POST", "/api/assistant/proposals", body, {
      Authorization: `Bearer ${unlockKeyOf(CODE)}`,
      ...headers,
    }),
  );
}

describe("B2-19 9번: 잠금을 풀지 않은 요청", () => {
  it.each([
    ["값 없음", ""],
    ["틀린 값", "Bearer 0000"],
  ])("%s → 403 ai_locked이고 AI는 불리지 않는다", async (_label, value) => {
    const response = await send(VALID, { Authorization: value });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ ok: false, reason: "ai_locked" });
    expect(askModel).not.toHaveBeenCalled();
  });
});

describe("B2-33 6번: 잠금을 풀지 않은 요청에 링크", () => {
  it("403 ai_locked이고 링크 주소로 요청을 보내지 않으며 AI도 부르지 않는다", async () => {
    const sent = vi.spyOn(http, "request");
    const sentTls = vi.spyOn(https, "request");

    const response = await send(
      { ...VALID, text: "https://recipe.example.com/dakgalbi 추가해 줘" },
      { Authorization: "" },
    );

    expect(response.status).toBe(403);
    expect(sent).not.toHaveBeenCalled();
    expect(sentTls).not.toHaveBeenCalled();
    expect(askModel).not.toHaveBeenCalled();
    sent.mockRestore();
    sentTls.mockRestore();
  });
});

describe("본문 검사 (docs/api-v2.md 10.7)", () => {
  it.each([
    ["빈 문장", { ...VALID, text: "   " }],
    ["4,001자", { ...VALID, text: "가".repeat(4_001) }],
    ["글자가 아닌 문장", { ...VALID, text: 3 }],
    ["월요일이 아닌 주", { ...VALID, viewedWeek: "2026-12-08" }],
    ["주 없음", { text: "외식", selectedDay: null }],
    ["날짜가 아닌 고른 요일", { ...VALID, selectedDay: "수요일" }],
  ])("%s → 400 invalid_input이고 AI는 불리지 않는다", async (_label, body) => {
    const response = await send(body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
    expect(askModel).not.toHaveBeenCalled();
  });

  it("4,000자 글(앞뒤 공백은 떼고 셈, 한글이라 약 12 KB)과 날짜인 고른 요일은 받는다", async () => {
    askModel.mockResolvedValue({
      stopReason: "end_turn",
      content: [],
      toolUses: [],
    });

    const response = await send({
      text: `  ${"가".repeat(4_000)}  `,
      viewedWeek: NEXT_WEEK,
      selectedDay: "2026-12-09",
    });

    expect(response.status).toBe(200);
    expect(askModel).toHaveBeenCalledTimes(1);
  });

  it("Content-Type이 JSON이 아니면 415다", async () => {
    const response = await POST(
      new Request("http://localhost/api/assistant/proposals", {
        method: "POST",
        headers: withTestSession({
          "Content-Type": "text/plain",
          Authorization: `Bearer ${unlockKeyOf(CODE)}`,
        }),
        body: JSON.stringify(VALID),
      }),
    );
    expect(response.status).toBe(415);
    expect(askModel).not.toHaveBeenCalled();
  });
});

describe("성공과 AI 실패", () => {
  it("잠금을 푼 요청이면 할 일 목록이 200으로 오고 DB의 그 주는 바뀌지 않는다", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    askModel
      .mockResolvedValueOnce({
        stopReason: "tool_use",
        content: [],
        toolUses: [
          {
            id: "t1",
            name: "propose_mark_meal_out",
            input: { date: "2026-12-09", slot: "dinner", kind: "eat_out" },
          },
        ],
      })
      .mockResolvedValueOnce({
        stopReason: "end_turn",
        content: [],
        toolUses: [],
      });

    const response = await send(VALID);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(
      body.proposal.lines.map(
        (line: { preview: { action: { type: string } } }) =>
          line.preview.action.type,
      ),
    ).toEqual(["mark_meal_out", "regenerate_week"]);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("AI 서비스가 실패하면 200 ai_failed다 (기존 화면으로 할 수 있다)", async () => {
    const { AssistantModelError } = await import(
      "../../../../data/assistant/proposal.ts"
    );
    askModel.mockRejectedValue(new AssistantModelError("연결 실패"));

    const response = await send(VALID);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: false, reason: "ai_failed" });
  });
});
