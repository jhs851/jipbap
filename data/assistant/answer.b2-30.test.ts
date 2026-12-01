import type Anthropic from "@anthropic-ai/sdk";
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
import { saveMealRating } from "../meal-rating.ts";
import { getRecipeListView } from "../recipes.ts";
import { getShoppingListViewForApp } from "../shopping-list.ts";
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

// B2-30 T1 묻는 말에 답하기. 읽기 도구는 AI 없이 직접 불러 값을 확인하고(6번), 답의 흐름은 대본대로 답하는 가짜 AI로 본다
// (실제 AI 호출 없음, 밤사이 규칙). 질문을 어떻게 읽는지는 AI의 몫이라 "AI가 이렇게 읽고 이렇게 답하면 결과가 이렇다"를 본다.
// 오늘은 2026-12-06(일)이다. 다음 주 2026-12-07은 초안이고 수요일·금요일이 단백질 부족이다 (기준 1,800 kcal · 165 g).

const SUNDAY = "2026-12-06";
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
const LAST_WEEK = "2026-11-23";
const WED = "2026-12-09";
const FRI = "2026-12-11";
const at = { today: SUNDAY };

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";
const BANANA_1 = "셰이크 1스쿱 + 바나나";

/**
 * 수요일: 제육볶음(700/45) + 1스쿱 바나나(220/25) + 차돌박이 숙주볶음 저녁(725/48) = 1,645 kcal / 118 g → 단백질 부족.
 * 금요일: 차돌박이 숙주볶음 점심(750/45) + 1스쿱 바나나 + 연어 구이(675/55) = 1,645 / 125 → 단백질 부족.
 * 나머지 월~토는 기준 충족, 일요일은 치팅이 있어 판정에서 빠진다. 목요일 저녁은 소고기 등심이다.
 */
const NEXT_DAYS: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  tue: ["소고기 등심 + 밥", APPLE_2, "대구 구이 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_1, "차돌박이 숙주볶음 + 밥"],
  thu: ["오징어볶음 + 밥", BANANA_2, "소고기 등심 + 밥"],
  fri: ["차돌박이 숙주볶음 + 밥", BANANA_1, "연어 구이 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "대구 구이 + 밥"],
  sun: ["cheat", BANANA_2, "닭가슴살 스테이크 + 밥"],
};

/** 모자란 날이 없는 주. 수요일 저녁은 외식이라 판정에서 빠진다 (모자란 날이 아니다, 9번). */
const MET_DAYS: Record<Weekday, DaySpec> = {
  ...NEXT_DAYS,
  wed: ["제육볶음 + 밥", BANANA_1, "eat_out"],
  fri: ["소고기 안심 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
};

/** v1 B-15 1번: 월 제육볶음, 화 돼지 목살 구이, 수 두부 김치찌개 점심이면 목살 180 + 200 + 130 = 510 g. */
const SALMON_DAY: DaySpec = ["소고기 안심 + 밥", BANANA_2, "연어 구이 + 밥"];
const B15_DAYS: Record<Weekday, DaySpec> = {
  mon: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  tue: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  wed: ["두부 김치찌개 + 밥", BANANA_2, "연어 구이 + 밥"],
  thu: SALMON_DAY,
  fri: SALMON_DAY,
  sat: SALMON_DAY,
  sun: ["cheat", BANANA_2, "연어 구이 + 밥"],
};

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await restoreSeededState(test);
});

afterAll(async () => {
  await test.close();
});

async function read(name: string, input: Record<string, unknown> = {}) {
  const result = await runAssistantReadTool(name, input, {
    userId: TEST_OWNER,
    today: SUNDAY,
    db: test.db,
  });
  if (!result.ok) throw new Error(`읽기 실패: ${result.reason}`);
  // AI에게 가는 모양 그대로 (JSON을 거친 값)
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

function scriptedModel(...turns: readonly (readonly Call[])[]) {
  const requests: Parameters<AskAssistantModel>[0][] = [];
  const askModel: AskAssistantModel = async (request) => {
    requests.push(structuredClone(request));
    return reply(turns[requests.length - 1] ?? []);
  };
  return { askModel, requests };
}

const readWeek = (weekStart: string): Call => ({
  name: "read_week_plan",
  input: { weekStart },
});
const answer = (text: string): Call => ({
  name: "answer_question",
  input: { text },
});

async function ask(
  model: { askModel: AskAssistantModel },
  text: string,
  viewedWeek = NEXT_WEEK,
): Promise<CreateAssistantProposalResult> {
  return createAssistantProposal(
    { text, viewedWeek, selectedDay: null },
    {
      userId: TEST_OWNER,
      db: test.db,
      today: SUNDAY,
      askModel: model.askModel,
      seed: () => 7,
    },
  );
}

function proposalOf(result: CreateAssistantProposalResult): AssistantProposal {
  if (!result.ok || !("proposal" in result)) {
    throw new Error(result.ok ? "레시피 초안이 왔다" : result.reason);
  }
  return result.proposal;
}

/** 도구 결과 블록들 (두 번째 요청에 붙어 간 것). */
function toolResultsOf(request: Parameters<AskAssistantModel>[0]) {
  const last = request.messages.at(-1);
  if (last === undefined || typeof last.content === "string") return [];
  return (last.content as Anthropic.ToolResultBlockParam[]).filter(
    (block) => block.type === "tool_result",
  );
}

async function snapshot() {
  return {
    next: await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, at),
    recipes: await getRecipeListView(TEST_OWNER, test.db),
  };
}

describe("B2-30 6번: 읽기 도구를 AI 없이 직접 부른다 (값은 기존 읽기 함수와 같다)", () => {
  beforeEach(async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: NEXT_DAYS });
  });

  it("1번: read_week_plan의 모자란 날은 수요일·금요일이고, 날마다 단백질이 B2-02로 읽은 값과 같다", async () => {
    const week = await read("read_week_plan", { weekStart: NEXT_WEEK });
    const view = await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, at);

    expect(week.plan.status).toBe("draft");
    expect(week.plan.missedDays).toEqual([WED, FRI]);
    expect(week.plan.excludedDays).toEqual(["2026-12-13"]);
    for (const [index, day] of (view.plan?.days ?? []).entries()) {
      expect(week.plan.days[index]).toMatchObject({
        date: day.date,
        status: day.verdict.status,
        reasons: day.verdict.reasons,
        kcal: day.verdict.kcal,
        proteinG: day.verdict.proteinG,
      });
    }
    expect(week.plan.days[2]).toMatchObject({
      proteinG: 118,
      reasons: ["protein_low"],
    });
    expect(week.plan.days[4]).toMatchObject({ proteinG: 125 });
  });

  it("2번: 목요일 저녁 메뉴가 B2-02의 그 칸과 같다", async () => {
    const week = await read("read_week_plan", { weekStart: NEXT_WEEK });
    const view = await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, at);
    const thursdayDinner = view.plan?.days[3].meals[2];

    expect(week.plan.days[3].meals[2]).toMatchObject({
      slot: "dinner",
      kind: "recipe",
      menu: thursdayDinner?.recipe?.name,
    });
    expect(week.plan.days[3].meals[2].menu).toBe("소고기 등심 + 밥");
  });

  it("3번: 확정 주의 목살은 510 g이고 장보기(B2-06)와 같다. 초안 주는 list가 null이다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: B15_DAYS,
    });
    const confirmed = await read("read_shopping_list", {
      weekStart: THIS_WEEK,
    });
    const pork = confirmed.list.find(
      (item: { name: string }) => item.name === "목살",
    );
    const shopping = await getShoppingListViewForApp(
      TEST_OWNER,
      THIS_WEEK,
      test.db,
      at,
    );
    const fromView = shopping.list?.categories
      .flatMap((group) => group.items)
      .find((item) => item.name === "목살");

    expect(pork).toMatchObject({ unit: "g", neededAmount: 510 });
    expect(fromView?.kind === "quantity" && fromView.neededAmount).toBe(510);
    expect(await read("read_shopping_list", { weekStart: NEXT_WEEK })).toEqual({
      weekStart: NEXT_WEEK,
      period: "future",
      list: null,
    });
  });

  it("4번: 제육볶음 칼로리가 B2-07 값과 같다. 별로 이력은 B2-13 이력의 메뉴들이다", async () => {
    const { recipes } = await read("read_recipes");
    const jeyuk = recipes.find(
      (recipe: { name: string }) => recipe.name === "제육볶음 + 밥",
    );
    const { groups } = await getRecipeListView(TEST_OWNER, test.db);
    const fromView = groups
      .flatMap((group) => group.recipes)
      .find((recipe) => recipe.name === "제육볶음 + 밥");
    expect(jeyuk).toMatchObject({ kcal: fromView?.kcal, proteinG: 45 });
    expect(jeyuk.kcal).toBe(700);

    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: B15_DAYS });
    for (const [date, slot, rating] of [
      ["2026-12-01", "dinner", "meh"],
      ["2026-12-02", "lunch", "meh"],
      ["2026-12-03", "lunch", "again"],
    ] as const) {
      const saved = await saveMealRating(
        TEST_OWNER,
        { date, slot, rating },
        test.db,
        at,
      );
      expect(saved.ok).toBe(true);
    }
    const { menus } = await read("read_meal_ratings");
    expect(menus).toEqual(
      expect.arrayContaining([
        { name: "연어 구이 + 밥", again: 0, meh: 1 },
        { name: "두부 김치찌개 + 밥", again: 0, meh: 1 },
        { name: "소고기 안심 + 밥", again: 1, meh: 0 },
      ]),
    );
  });

  it("9번: 모자란 날이 없는 주는 missedDays가 비고, 외식이 있는 수요일은 판정 제외(excludedDays)다", async () => {
    await restoreSeededState(test);
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: MET_DAYS });
    const week = await read("read_week_plan", { weekStart: NEXT_WEEK });
    expect(week.plan.missedDays).toEqual([]);
    expect(week.plan.excludedDays).toEqual([WED, "2026-12-13"]);
  });

  it("9번·10번: 식단이 없는 주는 plan이 null이다. 지난 주도 읽힌다", async () => {
    expect(await read("read_week_plan", { weekStart: "2026-12-14" })).toEqual({
      weekStart: "2026-12-14",
      period: "future",
      standard: { dailyKcal: 1800, dailyProteinG: 165 },
      plan: null,
    });
    expect(await read("read_week_plan", { weekStart: LAST_WEEK })).toEqual({
      weekStart: LAST_WEEK,
      period: "past",
      standard: { dailyKcal: 1800, dailyProteinG: 165 },
      plan: null,
    });
    await insertWeekPlan(test.db, {
      weekStart: LAST_WEEK,
      status: "confirmed",
      days: B15_DAYS,
    });
    const past = await read("read_week_plan", { weekStart: LAST_WEEK });
    expect(past.period).toBe("past");
    expect(past.plan.days[3].meals[2].menu).toBe("연어 구이 + 밥");
  });

  it("기억해 둔 일정과 설정도 읽는다", async () => {
    expect(
      await read("read_remembered_meals", { weekStart: "2026-12-14" }),
    ).toEqual({ weekStart: "2026-12-14", meals: [] });
    expect(await read("read_settings")).toMatchObject({
      dailyKcal: 1800,
      dailyProteinG: 165,
      cheatWeekday: "sun",
      cheatSlot: "lunch",
    });
  });

  it("월요일이 아닌 주와 없는 도구는 거절된다. 읽어도 DB는 그대로다", async () => {
    const before = await snapshot();
    expect(
      await runAssistantReadTool(
        "read_week_plan",
        { weekStart: WED },
        { userId: TEST_OWNER, today: SUNDAY, db: test.db },
      ),
    ).toEqual({ ok: false, reason: "invalid_input" });
    expect(
      await runAssistantReadTool(
        "read_weather",
        {},
        { userId: TEST_OWNER, today: SUNDAY, db: test.db },
      ),
    ).toEqual({ ok: false, reason: "unknown_tool" });
    expect(
      await runAssistantReadTool(
        "read_recipes",
        { extra: 1 },
        { userId: TEST_OWNER, today: SUNDAY, db: test.db },
      ),
    ).toEqual({ ok: false, reason: "invalid_input" });
    for (const name of ["read_week_plan", "read_shopping_list"]) {
      await read(name, { weekStart: NEXT_WEEK });
    }
    expect(await snapshot()).toEqual(before);
  });
});

describe("B2-30 1~5·7·9·10번: 문장 → 답 (가짜 AI)", () => {
  beforeEach(async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: NEXT_DAYS });
  });

  it("1번: 읽고 답하면 답이 오고, 할 일 목록은 비어 있으며 DB는 그대로다. AI 호출은 2번이다", async () => {
    const before = await snapshot();
    const model = scriptedModel(
      [readWeek(NEXT_WEEK)],
      [
        answer(
          "이번 주 단백질이 모자란 날은 수요일(12월 9일, 118 g)과 금요일(12월 11일, 125 g)이에요. 기준은 165 g이에요.",
        ),
      ],
    );

    const proposal = proposalOf(await ask(model, "이번 주 단백질 모자란 날?"));

    expect(proposal).toEqual({
      lines: [],
      notes: [],
      answer:
        "이번 주 단백질이 모자란 날은 수요일(12월 9일, 118 g)과 금요일(12월 11일, 125 g)이에요. 기준은 165 g이에요.",
    });
    expect(model.requests).toHaveLength(2);
    // 두 번째 요청에 읽기 결과가 붙어 갔다
    const [result] = toolResultsOf(model.requests[1]);
    expect(result?.tool_use_id).toBe("tool-0-read_week_plan");
    expect(JSON.parse(result?.content as string).plan.missedDays).toEqual([
      WED,
      FRI,
    ]);
    expect(await snapshot()).toEqual(before);
  });

  it("6번: 답의 숫자가 읽은 값 어디에도 없으면(수요일 단백질 118 g을 131 g이라고 함) 답을 내보내지 않고 answer_unverified 사유가 온다", async () => {
    // 131은 읽기 결과에 없는 수다 (검사는 숫자가 읽은 값 어딘가에 있는지를 본다)
    const week = await read("read_week_plan", { weekStart: NEXT_WEEK });
    expect(numbersIn(JSON.stringify(week))).not.toContain(131);
    const model = scriptedModel(
      [readWeek(NEXT_WEEK)],
      [answer("수요일 단백질은 131 g이에요.")],
    );

    expect(proposalOf(await ask(model, "수요일 단백질?"))).toEqual({
      lines: [],
      notes: [expect.objectContaining({ reason: "answer_unverified" })],
      answer: null,
    });
  });

  it("6번: 읽기 도구를 부르지 않고 지어낸 숫자로 답해도 내보내지 않는다", async () => {
    const model = scriptedModel([answer("제육볶음은 712 kcal이에요.")]);
    expect(
      proposalOf(await ask(model, "제육볶음 칼로리 얼마야?")).notes,
    ).toEqual([expect.objectContaining({ reason: "answer_unverified" })]);
  });

  it("2번: 목요일 저녁 메뉴 답", async () => {
    const model = scriptedModel(
      [readWeek(NEXT_WEEK)],
      [answer("목요일(12월 10일) 저녁은 소고기 등심 + 밥이에요.")],
    );
    expect(proposalOf(await ask(model, "목요일 저녁 뭐야?")).answer).toBe(
      "목요일(12월 10일) 저녁은 소고기 등심 + 밥이에요.",
    );
  });

  it("3번: 확정 주의 목살 510 g, 확정 전 주는 장보기 목록이 없다는 답", async () => {
    await insertWeekPlan(test.db, {
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: B15_DAYS,
    });
    const confirmed = scriptedModel(
      [{ name: "read_shopping_list", input: { weekStart: THIS_WEEK } }],
      [answer("목살은 510 g이 필요해요.")],
    );
    expect(
      proposalOf(await ask(confirmed, "목살 얼마나 사야 돼?", THIS_WEEK))
        .answer,
    ).toBe("목살은 510 g이 필요해요.");

    const draft = scriptedModel(
      [{ name: "read_shopping_list", input: { weekStart: NEXT_WEEK } }],
      [answer("확정된 식단이 없어 장보기 목록이 아직 없어요.")],
    );
    expect(proposalOf(await ask(draft, "목살 얼마나 사야 돼?")).answer).toBe(
      "확정된 식단이 없어 장보기 목록이 아직 없어요.",
    );
  });

  it("4번: 레시피 칼로리와 별로 이력 답", async () => {
    const kcal = scriptedModel(
      [{ name: "read_recipes", input: {} }],
      [answer("제육볶음 + 밥은 700 kcal, 단백질 45 g이에요.")],
    );
    expect(proposalOf(await ask(kcal, "제육볶음 칼로리 얼마야?")).answer).toBe(
      "제육볶음 + 밥은 700 kcal, 단백질 45 g이에요.",
    );

    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: B15_DAYS });
    await saveMealRating(
      TEST_OWNER,
      { date: "2026-12-01", slot: "dinner", rating: "meh" },
      test.db,
      at,
    );
    const meh = scriptedModel(
      [{ name: "read_meal_ratings", input: {} }],
      [answer("별로라고 한 메뉴는 연어 구이 + 밥(1번)이에요.")],
    );
    expect(proposalOf(await ask(meh, "별로라고 한 메뉴 뭐 있어?")).answer).toBe(
      "별로라고 한 메뉴는 연어 구이 + 밥(1번)이에요.",
    );
  });

  it.each([["내일 비 와?"], ["제육볶음 어떻게 만들어?"]])(
    '5번: "%s"는 답 대신 unanswerable_question 사유가 온다. AI 호출은 1번이다',
    async (text) => {
      const model = scriptedModel([
        {
          name: "report_unhandled",
          input: {
            reason: "unanswerable_question",
            quote: text,
            screen: null,
          },
        },
      ]);

      const proposal = proposalOf(await ask(model, text));
      expect(proposal.answer).toBeNull();
      expect(proposal.lines).toEqual([]);
      expect(proposal.notes).toEqual([
        expect.objectContaining({
          reason: "unanswerable_question",
          quote: text,
          screen: null,
          candidates: null,
          fieldErrors: null,
        }),
      ]);
    },
  );

  it("7번: 할 일과 질문이 함께면 답과 줄이 함께 온다. 답은 적용 전 기준이다 (수요일 외식 전 수요일 118 g)", async () => {
    const before = await snapshot();
    const model = scriptedModel(
      [
        {
          name: "propose_mark_meal_out",
          input: { date: WED, slot: "dinner", kind: "eat_out" },
        },
        readWeek(NEXT_WEEK),
      ],
      [
        answer(
          "지금 식단에서 단백질이 모자란 날은 수요일(118 g)과 금요일(125 g)이에요.",
        ),
      ],
    );

    const proposal = proposalOf(
      await ask(model, "수요일 저녁 외식하고 이번 주 단백질 모자란 날 알려 줘"),
    );

    expect(proposal.answer).toBe(
      "지금 식단에서 단백질이 모자란 날은 수요일(118 g)과 금요일(125 g)이에요.",
    );
    expect(proposal.lines.map((line) => line.preview.action.type)).toEqual([
      "mark_meal_out",
      "regenerate_week",
    ]);
    expect(proposal.notes).toEqual([]);
    expect(await snapshot()).toEqual(before);
  });

  it("9번: 모자란 날이 없으면 '없음'을 말하는 답이 온다 (빈 답은 내보내지 않는다)", async () => {
    await restoreSeededState(test);
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: MET_DAYS });
    const model = scriptedModel(
      [readWeek(NEXT_WEEK)],
      [answer("이번 주는 단백질이 모자란 날이 없어요.")],
    );
    expect(
      proposalOf(await ask(model, "이번 주 단백질 모자란 날?")).answer,
    ).toBe("이번 주는 단백질이 모자란 날이 없어요.");

    const empty = scriptedModel([readWeek(NEXT_WEEK)], [answer("   ")]);
    expect(
      proposalOf(await ask(empty, "이번 주 단백질 모자란 날?")),
    ).toMatchObject({
      answer: null,
      notes: [expect.objectContaining({ reason: "answer_unverified" })],
    });
  });

  it("10번: 지난주 칸도 읽어 답한다. 식단이 있던 적 없는 주는 '식단 없음'이다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: LAST_WEEK,
      status: "confirmed",
      days: B15_DAYS,
    });
    const past = scriptedModel(
      [readWeek(LAST_WEEK)],
      [answer("지난주 목요일(11월 26일) 저녁은 연어 구이 + 밥이었어요.")],
    );
    expect(
      proposalOf(await ask(past, "지난주 목요일 저녁 뭐였어?")).answer,
    ).toBe("지난주 목요일(11월 26일) 저녁은 연어 구이 + 밥이었어요.");

    const never = scriptedModel(
      [readWeek("2026-11-16")],
      [answer("그 주(11월 16일 주)는 식단이 없어요.")],
    );
    expect(
      proposalOf(await ask(never, "2주 전 월요일 점심 뭐였어?")).answer,
    ).toBe("그 주(11월 16일 주)는 식단이 없어요.");
  });

  it("8번(AI 호출 상한): 읽기를 세 번 이어 한 뒤 네 번째 응답이 답만 내면 받는다. 네 번째도 읽기를 부르면 too_many_steps다", async () => {
    const reads = [readWeek(NEXT_WEEK)];
    const answered = scriptedModel(reads, reads, reads, [
      answer("수요일 단백질은 118 g이에요."),
    ]);
    expect(proposalOf(await ask(answered, "수요일 단백질?")).answer).toBe(
      "수요일 단백질은 118 g이에요.",
    );
    expect(answered.requests).toHaveLength(4);

    const endless = scriptedModel(reads, reads, reads, reads);
    expect(await ask(endless, "수요일 단백질?")).toEqual({
      ok: false,
      reason: "too_many_steps",
    });
  });

  it("읽기 도구 입력이 틀리면 도구 결과가 오류로 가고, AI가 고쳐 다시 읽으면 답한다", async () => {
    const model = scriptedModel(
      [readWeek(WED)],
      [readWeek(NEXT_WEEK)],
      [answer("금요일 단백질은 125 g이에요.")],
    );
    expect(proposalOf(await ask(model, "금요일 단백질?")).answer).toBe(
      "금요일 단백질은 125 g이에요.",
    );
    const [first] = toolResultsOf(model.requests[1]);
    expect(first).toMatchObject({ is_error: true });
    expect(JSON.parse(first?.content as string)).toEqual({
      ok: false,
      reason: "invalid_input",
    });
  });

  it("오류였던 읽기 결과는 답 검사의 근거가 되지 않는다 (읽은 값만 근거다)", async () => {
    const model = scriptedModel(
      [readWeek(WED)],
      [answer("수요일 단백질은 118 g이에요.")],
    );
    expect(proposalOf(await ask(model, "수요일 단백질?"))).toMatchObject({
      answer: null,
      notes: [expect.objectContaining({ reason: "answer_unverified" })],
    });
  });
});
