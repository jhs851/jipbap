import { beforeEach, describe, expect, it, vi } from "vitest";
import { unlockKeyOf } from "../../../../data/ai-lock-key.ts";
import {
  setUpRouteTestDatabase,
  type WeekDays,
} from "../../../../data/testing/route-test-database.ts";
import { jsonRequest } from "../../_shared/testing/route-request.ts";

// E2E 서버의 가짜 AI: 실제 route.ts가 E2E_AI_SCRIPT의 대본으로 답하고 실제 AI는 부르지 않는다 (data/ai/e2e-ai-script.ts).

vi.mock(
  "../../../../db/client.ts",
  async () =>
    (await import("../../../../data/testing/app-db-mock.ts")).appDbMock,
);

// 실제 Claude 호출 자리. 불리면 테스트가 실패한다
const realModel = vi.hoisted(() => vi.fn());
vi.mock("../../../../data/ai/assistant-model.ts", () => ({
  askClaudeAssistant: realModel,
}));

const { POST } = await import("./route.ts");

const CODE = "jipbap-e2e-lock-code-000001";
const SAMPLE = new URL(
  "../../../../e2e/ai-scripts/sample.json",
  import.meta.url,
).pathname;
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

const test = setUpRouteTestDatabase({ today: "2026-12-06" });

beforeEach(() => {
  realModel.mockReset();
  vi.stubEnv("AI_LOCK_CODE", CODE);
  vi.stubEnv("E2E_AI_SCRIPT", SAMPLE);
  vi.stubEnv("DATABASE_URL", "postgresql://e2e@127.0.0.1:54329/postgres");
});

function send(text: string) {
  return POST(
    jsonRequest(
      "POST",
      "/api/assistant/proposals",
      { text, viewedWeek: "2026-12-07", selectedDay: null },
      { Authorization: `Bearer ${unlockKeyOf(CODE)}` },
    ),
  );
}

describe("E2E 서버의 가짜 AI (route)", () => {
  it("대표 대본 문장은 대본대로 할 일 목록이 온다. 실제 AI는 불리지 않는다", async () => {
    await test.insertWeekPlan({ weekStart: "2026-12-07", days: DAYS });
    const response = await send("수요일 저녁 회식, 토요일 점심 외식");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(
      body.proposal.lines.map(
        (line: { preview: { action: { type: string } } }) =>
          line.preview.action.type,
      ),
    ).toEqual(["mark_meal_out", "mark_meal_out", "regenerate_week"]);
    expect(realModel).not.toHaveBeenCalled();
  });

  it("재료 영양 대본(두부 영양 알려줘)은 읽기 도구를 실제로 돌리고 답 검사를 통과한 답이 온다", async () => {
    const response = await send("두부 영양 알려줘");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.proposal.answer).toBe(
      "두부는 1모당 295 kcal, 단백질 25 g, 탄수화물 9.8 g, 지방 17 g이에요.",
    );
    expect(realModel).not.toHaveBeenCalled();
  });

  it("DB가 E2E 로컬 DB가 아니면 켜지지 않고 500이다 (실제 AI로 가지 않는다)", async () => {
    vi.stubEnv(
      "DATABASE_URL",
      "postgresql://u:p@aws-0.pooler.supabase.com:6543/postgres",
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await send("수요일 저녁 회식, 토요일 점심 외식");
    expect(response.status).toBe(500);
    expect(realModel).not.toHaveBeenCalled();
  });

  it("E2E_AI_SCRIPT가 없으면 실제 AI 자리를 부른다 (지금처럼)", async () => {
    vi.stubEnv("E2E_AI_SCRIPT", undefined);
    realModel.mockResolvedValue({
      stopReason: "end_turn",
      content: [],
      toolUses: [],
    });
    await send("수요일 저녁 회식");
    expect(realModel).toHaveBeenCalled();
  });
});
