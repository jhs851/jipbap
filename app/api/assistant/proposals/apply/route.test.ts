import { beforeEach, describe, expect, it, vi } from "vitest";
import { unlockKeyOf } from "../../../../../data/ai-lock-key.ts";
import { previewAssistantActions } from "../../../../../data/assistant/actions.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../../data/testing/route-test-database.ts";
import { getWeekPlanView } from "../../../../../data/week-plan.ts";
import type { AssistantAction } from "../../../../../domain/assistant-action.ts";
import { jsonRequest } from "../../../_shared/testing/route-request.ts";

// B2-21 5번과 API 모양: 실제 route.ts의 POST를 부른다. 적용은 AI를 부르지 않는다 (AI 호출 함수를 가짜로 두고 불리지 않는지 본다).

vi.mock(
  "../../../../../db/client.ts",
  async () =>
    (await import("../../../../../data/testing/app-db-mock.ts")).appDbMock,
);
const askModel = vi.hoisted(() => vi.fn());
vi.mock("../../../../../data/ai/assistant-model.ts", () => ({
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

function send(body: unknown, authorization = `Bearer ${unlockKeyOf(CODE)}`) {
  return POST(
    jsonRequest("POST", "/api/assistant/proposals/apply", body, {
      Authorization: authorization,
    }),
  );
}

const MARK: AssistantAction = {
  type: "mark_meal_out",
  date: "2026-12-09",
  slot: "dinner",
  kind: "eat_out",
};

/** 미리 보기로 그 줄의 기준을 받는다 (확인 화면이 받는 값과 같다). */
async function lineFor(action: AssistantAction) {
  const [preview] = await previewAssistantActions(
    [action],
    { userId: test.userId, today: TODAY },
    test.db,
  );
  if (preview?.basis == null) throw new Error("미리 보기가 거절됐다");
  return { action, basis: preview.basis };
}

describe("B2-21 5번: 잠금은 검사하고 AI는 부르지 않는다", () => {
  it("잠금을 풀지 않은 요청은 403 ai_locked이고 저장되지 않는다", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    const response = await send(
      { lines: [await lineFor(MARK)] },
      "Bearer 0000",
    );

    expect(response.status).toBe(403);
    const view = await getWeekPlanView(test.userId, NEXT_WEEK, test.db, {
      today: TODAY,
    });
    expect(view.plan?.days[2]?.meals[2]?.kind).toBe("recipe");
  });

  it("잠금을 푼 요청이면 저장되고 AI 호출 함수는 한 번도 불리지 않는다", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    const response = await send({ lines: [await lineFor(MARK)] });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, applied: 1 });
    expect(askModel).not.toHaveBeenCalled();
    const view = await getWeekPlanView(test.userId, NEXT_WEEK, test.db, {
      today: TODAY,
    });
    expect(view.plan?.days[2]?.meals[2]?.kind).toBe("eat_out");
  });
});

describe("본문 검사 (docs/api-v2.md 10.9)", () => {
  it.each([
    ["줄 없음", { lines: [] }],
    ["lines가 배열이 아님", { lines: "x" }],
    [
      "31줄",
      {
        lines: Array.from({ length: 31 }, () => ({
          action: MARK,
          basis: { before: "", after: "" },
        })),
      },
    ],
    ["기준 없음", { lines: [{ action: MARK }] }],
    [
      "정해지지 않은 교체(recipeId null)",
      {
        lines: [
          {
            action: {
              type: "swap_meal",
              date: "2026-12-09",
              slot: "dinner",
              recipeId: null,
            },
            basis: { before: "", after: "" },
          },
        ],
      },
    ],
    [
      "없는 종류",
      {
        lines: [
          { action: { type: "save_all" }, basis: { before: "", after: "" } },
        ],
      },
    ],
    [
      "날짜 모양이 틀림",
      {
        lines: [
          {
            action: { ...MARK, date: "12월 9일" },
            basis: { before: "", after: "" },
          },
        ],
      },
    ],
    [
      "월요일이 아닌 주",
      {
        lines: [
          {
            action: { type: "confirm_week", weekStart: "2026-12-08" },
            basis: { before: "", after: "" },
          },
        ],
      },
    ],
    [
      "모르는 항목이 더 있음",
      {
        lines: [
          { action: { ...MARK, extra: 1 }, basis: { before: "", after: "" } },
        ],
      },
    ],
  ])("%s → 400 invalid_input", async (_label, body) => {
    const response = await send(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it("30줄은 받는다 (모양만 보고, 기준이 맞지 않아 거절된다)", async () => {
    await test.insertWeekPlan({ weekStart: NEXT_WEEK, days: DAYS });
    const lines = Array.from({ length: 30 }, () => ({
      action: MARK,
      basis: { before: "x", after: "x" },
    }));

    const response = await send({ lines });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({ ok: false, reason: "rejected" });
    expect(body.rejected).toHaveLength(30);
  });
});
