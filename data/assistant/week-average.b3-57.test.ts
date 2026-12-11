import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type DaySpec,
  insertWeekPlan,
} from "../../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import { TEST_OWNER } from "../../db/testing/test-owner.ts";
import type {
  AssistantProposal,
  CreateAssistantProposalResult,
} from "../../domain/assistant-action.ts";
import { numbersIn } from "../../domain/assistant-answer.ts";
import type { Weekday } from "../../domain/settings.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../testing/seeded-database.ts";
import { getWeekPlanView } from "../week-plan.ts";
import {
  type AskAssistantModel,
  createAssistantProposal,
  type ModelReply,
} from "./proposal.ts";
import { runAssistantReadTool } from "./read-tools.ts";

// 묶음 바 B3-57 (C-12) "이번 주 단백질 하루 평균 얼마야?" (docs/api-v3.md 16.1).
// 읽기 도구 결과에 서버가 계산한 하루 평균(plan.dailyAverage)을 싣는다. AI는 대본대로 답하는 가짜다(실제 AI 호출 없음).
// 오늘은 2026-12-06(일). 다음 주 2026-12-07의 일요일은 치팅이라 판정에서 빠진다.

const SUNDAY = "2026-12-06";
const WEEK = "2026-12-07";
const EMPTY_WEEK = "2026-12-14";

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";
const BANANA_1 = "셰이크 1스쿱 + 바나나";

const DAYS: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  tue: ["소고기 등심 + 밥", APPLE_2, "대구 구이 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_1, "eat_out"],
  thu: ["오징어볶음 + 밥", BANANA_2, "소고기 등심 + 밥"],
  fri: ["차돌박이 숙주볶음 + 밥", BANANA_1, "연어 구이 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "대구 구이 + 밥"],
  sun: ["cheat", BANANA_2, "닭가슴살 스테이크 + 밥"],
};

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});
beforeEach(async () => {
  await restoreSeededState(test);
  await insertWeekPlan(test.db, { weekStart: WEEK, days: DAYS });
});
afterAll(async () => {
  await test.close();
});

async function readWeek(weekStart: string) {
  const result = await runAssistantReadTool(
    "read_week_plan",
    { weekStart },
    { userId: TEST_OWNER, today: SUNDAY, db: test.db },
  );
  if (!result.ok) throw new Error(result.reason);
  return JSON.parse(JSON.stringify(result.data));
}

type Call = { name: string; input: Record<string, unknown> };
function reply(calls: readonly Call[]): ModelReply {
  const toolUses = calls.map((call, index) => ({
    id: `tool-${index}-${call.name}`,
    name: call.name,
    input: call.input,
  }));
  return {
    stopReason: calls.length === 0 ? "end_turn" : "tool_use",
    content: toolUses.map((use) => ({ type: "tool_use" as const, ...use })),
    toolUses,
  };
}
function scripted(...turns: readonly (readonly Call[])[]) {
  let calls = 0;
  const askModel: AskAssistantModel = async () => reply(turns[calls++] ?? []);
  return askModel;
}
const read = (weekStart: string): Call => ({
  name: "read_week_plan",
  input: { weekStart },
});
const answer = (text: string): Call => ({
  name: "answer_question",
  input: { text },
});

async function ask(
  askModel: AskAssistantModel,
  text = "이번 주 단백질 하루 평균 얼마야?",
): Promise<AssistantProposal> {
  const result: CreateAssistantProposalResult = await createAssistantProposal(
    { text, viewedWeek: WEEK, selectedDay: null },
    { userId: TEST_OWNER, db: test.db, today: SUNDAY, askModel, seed: () => 7 },
  );
  if (!result.ok || !("proposal" in result)) throw new Error("목록이 아니다");
  return result.proposal;
}

describe("B3-57 2번: 평균은 앱 하루 상태의 날마다 값으로 서버가 계산한 것과 같다", () => {
  it("판정한 날(월·화·목·금·토)만, 외식 있는 수요일·치팅 있는 일요일은 뺀다", async () => {
    const week = await readWeek(WEEK);
    const view = await getWeekPlanView(TEST_OWNER, WEEK, test.db, {
      today: SUNDAY,
    });
    const judged = (view.plan?.days ?? []).filter(
      (day) => day.verdict.status !== "excluded",
    );
    const expected =
      Math.round(
        (judged.reduce((sum, day) => sum + day.verdict.proteinG, 0) /
          judged.length) *
          10,
      ) / 10;
    expect(judged.map((day) => day.date)).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
    ]);
    expect(week.plan.dailyAverage).toMatchObject({
      countedDays: judged.map((day) => day.date),
      skippedDays: ["2026-12-09", "2026-12-13"],
      proteinG: expected,
    });
  });
});

describe("B3-57 1·4번: 평균 숫자 하나로 답하고, 답 검사(B2-30)를 통과한다", () => {
  it("원인 확인: 고치기 전 결과(dailyAverage 없음)에는 평균 숫자가 없어, AI가 평균을 계산해 말하면 answer_unverified였다", async () => {
    const week = await readWeek(WEEK);
    const average = week.plan.dailyAverage.proteinG as number;
    const { dailyAverage: _added, ...before } = week.plan;
    expect(numbersIn(JSON.stringify({ ...week, plan: before }))).not.toContain(
      average,
    );
  });

  it("dailyAverage의 숫자로 답하면 그대로 나간다", async () => {
    const week = await readWeek(WEEK);
    const average = week.plan.dailyAverage.proteinG as number;
    const text = `이번 주 단백질 하루 평균은 ${average} g이에요. 외식·치팅이 있는 날은 빼고 계산했어요.`;
    const proposal = await ask(scripted([read(WEEK)], [answer(text)]));
    expect(proposal.answer).toBe(text);
    expect(proposal.notes).toEqual([]);
  });

  it("다른 숫자(지어낸 평균)로 답하면 내보내지 않는다", async () => {
    const proposal = await ask(
      scripted([read(WEEK)], [answer("하루 평균은 147.3 g이에요.")]),
    );
    expect(proposal.answer).toBeNull();
    expect(proposal.notes).toEqual([
      expect.objectContaining({ reason: "answer_unverified" }),
    ]);
  });
});

describe("B3-57 3번: 식단이 없으면 숫자를 만들지 않는다", () => {
  it("식단이 없는 주: plan null → '평균을 낼 수 없다' 답이 나간다", async () => {
    expect((await readWeek(EMPTY_WEEK)).plan).toBeNull();
    const text = "그 주에는 식단이 없어서 하루 평균을 낼 수 없어요.";
    const proposal = await ask(scripted([read(EMPTY_WEEK)], [answer(text)]));
    expect(proposal.answer).toBe(text);
  });

  it("모든 날이 판정 제외면 dailyAverage null", async () => {
    const allOut: Record<Weekday, DaySpec> = {
      mon: ["eat_out", BANANA_2, "skip"],
      tue: ["cheat", BANANA_2, "eat_out"],
      wed: ["eat_out", BANANA_2, "eat_out"],
      thu: ["skip", BANANA_2, "eat_out"],
      fri: ["eat_out", BANANA_2, "eat_out"],
      sat: ["eat_out", BANANA_2, "cheat"],
      sun: ["cheat", BANANA_2, "eat_out"],
    };
    await insertWeekPlan(test.db, { weekStart: EMPTY_WEEK, days: allOut });
    expect((await readWeek(EMPTY_WEEK)).plan.dailyAverage).toBeNull();
  });
});

describe("read_week_plan 설명이 평균 답하는 법을 말한다", () => {
  it("dailyAverage·나열하지 않음·null이면 낼 수 없음", async () => {
    const { ASSISTANT_READ_TOOLS } = await import("./read-tools.ts");
    const description =
      ASSISTANT_READ_TOOLS.find((tool) => tool.name === "read_week_plan")
        ?.description ?? "";
    expect(description).toContain("plan.dailyAverage");
    expect(description).toContain("날마다 값을 나열하지 않는다");
    expect(description).toContain("평균을 낼 수 없다");
  });
});
