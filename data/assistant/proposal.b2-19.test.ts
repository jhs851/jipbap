import type Anthropic from "@anthropic-ai/sdk";
import { and, inArray, ne } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recipes } from "../../db/schema.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import { TEST_OWNER } from "../../db/testing/test-owner.ts";
import type {
  AssistantProposal,
  CreateAssistantProposalResult,
  WeekChange,
} from "../../domain/assistant-action.ts";
import { type Slot, servesSlot } from "../../domain/recipe.ts";
import type { Weekday } from "../../domain/settings.ts";
import { saveMealRating } from "../meal-rating.ts";
import { getRememberedMeals } from "../remembered-meals.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../testing/seeded-database.ts";
import { getWeekPlanView } from "../week-plan.ts";
import { loadRecipePool } from "../week-store.ts";
import {
  type AskAssistantModel,
  AssistantModelError,
  createAssistantProposal,
  MAX_ASSISTANT_CALLS,
  type ModelReply,
} from "./proposal.ts";

// B2-19 T1 문장 → 할 일 목록. AI 서비스는 가짜 응답(대본)으로 바꿔 끼운다 (실제 호출 없음, 밤사이 규칙).
// 문장을 어떻게 읽는지(회식 → 고르기 등)는 AI의 몫이라 여기서는 "AI가 이렇게 도구를 부르면 목록이 이렇게 된다"를 본다.
// 실제 AI의 읽기는 아침에 로컬 개발용 키로 확인한다 (docs/api-v2.md 10.7).

const SUNDAY = "2026-12-06";
const NEXT_WEEK = "2026-12-07";
const THIS_WEEK = "2026-11-30";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";

const DAYS: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "연어 구이 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", "셰이크 1스쿱 + 바나나", "닭가슴살 스테이크 + 밥"],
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

type Call = { name: string; input: Record<string, unknown> };

/** AI가 한 번에 부르는 도구들. 빈 배열이면 도구 없이 끝낸다. */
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

/** 대본대로 답하는 가짜 AI. 부른 요청을 모아 둔다. 대본이 끝나면 도구 없이 끝낸다. */
function scriptedModel(...turns: readonly (readonly Call[])[]) {
  const requests: Parameters<AskAssistantModel>[0][] = [];
  const askModel: AskAssistantModel = async (request) => {
    requests.push(structuredClone(request));
    return reply(turns[requests.length - 1] ?? []);
  };
  return { askModel, requests };
}

const markOut = (date: string, slot: string, kind: string | null): Call => ({
  name: "propose_mark_meal_out",
  input: { date, slot, kind },
});

async function propose(
  model: { askModel: AskAssistantModel },
  options: { today?: string; viewedWeek?: string; text?: string } = {},
): Promise<CreateAssistantProposalResult> {
  return createAssistantProposal(
    {
      text: options.text ?? "문장",
      viewedWeek: options.viewedWeek ?? NEXT_WEEK,
      selectedDay: null,
    },
    {
      userId: TEST_OWNER,
      db: test.db,
      today: options.today ?? SUNDAY,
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

function weekOf(change: readonly WeekChange[] | null): WeekChange {
  const week = change?.[0];
  if (week === undefined) throw new Error("바뀐 주가 없다");
  return week;
}

async function viewOf(weekStart: string, today = SUNDAY) {
  return getWeekPlanView(TEST_OWNER, weekStart, test.db, { today });
}

async function recipeId(slot: string, name: string): Promise<number> {
  const found = (await loadRecipePool(test.db, TEST_OWNER)).find(
    (recipe) => servesSlot(recipe.meal, slot as Slot) && recipe.name === name,
  );
  if (found === undefined) throw new Error(`없는 레시피 ${name}`);
  return found.id;
}

describe("B2-19 1·2번: 초안 주의 예외 두 줄과 나머지 새로 짜기 한 줄 (v2 Q43 B, Q9 B)", () => {
  it('"수요일 저녁 회식, 토요일 점심 외식": 고르기 줄, 외식 줄, 끝에 새로 짜기 한 줄. DB는 그대로', async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    const before = await viewOf(NEXT_WEEK);
    const model = scriptedModel([
      markOut("2026-12-09", "dinner", null),
      markOut("2026-12-12", "lunch", "eat_out"),
    ]);

    const { lines, notes } = proposalOf(await propose(model));

    expect(notes).toEqual([]);
    expect(
      lines.map((line) => [line.id, line.preview.action, line.notices]),
    ).toEqual([
      [
        "line-1",
        {
          type: "mark_meal_out",
          date: "2026-12-09",
          slot: "dinner",
          kind: null,
        },
        ["choose_out_kind"],
      ],
      [
        "line-2",
        {
          type: "mark_meal_out",
          date: "2026-12-12",
          slot: "lunch",
          kind: "eat_out",
        },
        [],
      ],
      [
        "line-3",
        {
          type: "regenerate_week",
          weekStart: NEXT_WEEK,
          seed: 7,
          keepPastDays: true,
        },
        ["swapped_meals_may_change", "keeps_out_meals"],
      ],
    ]);
    // 예외 줄마다 바뀌는 칸과 장보기 변화: 수요일 저녁 대구는 그 끼니에만 쓰여 빠진다
    const wednesday = weekOf(lines[0]?.preview.change ?? null);
    expect(wednesday.cells).toHaveLength(1);
    expect(wednesday.shopping).toContainEqual(
      expect.objectContaining({ name: "대구(또는 광어)", after: null }),
    );
    expect(
      weekOf(lines[1]?.preview.change ?? null).shopping.length,
    ).toBeGreaterThan(0);
    // 2번: 새로 짜기 줄의 바뀌는 칸에 예외 두 칸과 치팅 칸이 없다
    const rest = weekOf(lines[2]?.preview.change ?? null);
    const touched = rest.cells.map((cell) => `${cell.date} ${cell.slot}`);
    expect(touched).not.toContain("2026-12-09 dinner");
    expect(touched).not.toContain("2026-12-12 lunch");
    expect(touched).not.toContain("2026-12-13 lunch");
    expect(rest.cells.every((cell) => cell.after?.kind === "recipe")).toBe(
      true,
    );

    expect(await viewOf(NEXT_WEEK)).toEqual(before);
  });

  it("10번: 그 주가 확정이면 예외 두 줄만 오고 새로 짜기 줄은 없다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const model = scriptedModel([
      markOut("2026-12-09", "dinner", null),
      markOut("2026-12-12", "lunch", "eat_out"),
    ]);

    const { lines } = proposalOf(await propose(model));

    expect(lines.map((line) => line.preview.action.type)).toEqual([
      "mark_meal_out",
      "mark_meal_out",
    ]);
  });

  it("11번 (Q43 B): 외식·스킵이 정해진 줄은 고르기 안내가 없고, 정해지지 않은 줄만 choose_out_kind다", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    const model = scriptedModel([
      markOut("2026-12-12", "lunch", "eat_out"),
      markOut("2026-12-11", "dinner", "skip"),
      markOut("2026-12-10", "dinner", null),
    ]);

    const { lines } = proposalOf(await propose(model));

    expect(lines.slice(0, 3).map((line) => line.notices)).toEqual([
      [],
      [],
      ["choose_out_kind"],
    ]);
  });

  it("13번 (Q61 A): 오늘이 수요일이고 월·화에 평가가 있으면 새로 짜기 줄의 바뀌는 칸에 월·화가 없다", async () => {
    const wednesday = "2026-12-09";
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    await saveMealRating(
      TEST_OWNER,
      { date: "2026-12-07", slot: "lunch", rating: "again" },
      test.db,
      { today: wednesday },
    );
    await saveMealRating(
      TEST_OWNER,
      { date: "2026-12-08", slot: "dinner", rating: "meh" },
      test.db,
      { today: wednesday },
    );
    const model = scriptedModel([markOut("2026-12-11", "dinner", null)]);

    const { lines } = proposalOf(await propose(model, { today: wednesday }));

    const rest = lines.find(
      (line) => line.preview.action.type === "regenerate_week",
    );
    const dates = weekOf(rest?.preview.change ?? null).cells.map(
      (cell) => cell.date,
    );
    expect(dates.length).toBeGreaterThan(0);
    expect(dates.every((date) => date >= wednesday)).toBe(true);
  });

  it("14번: 새로 짜기가 거절되는 상태(활성 점심 레시피 1개)면 새로 짜기 줄 대신 그 사유가 오고 예외 줄은 남는다", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    await test.db
      .update(recipes)
      .set({ isActive: false })
      .where(
        and(
          inArray(recipes.meal, ["lunch", "lunch_dinner"]),
          ne(recipes.name, "제육볶음 + 밥"),
        ),
      );
    const model = scriptedModel([markOut("2026-12-10", "dinner", "eat_out")]);

    const { lines, notes } = proposalOf(await propose(model));

    expect(lines.map((line) => line.preview.action.type)).toEqual([
      "mark_meal_out",
    ]);
    expect(notes).toEqual([
      {
        reason: "lunch_recipes_too_few",
        date: null,
        slot: null,
        weekStart: NEXT_WEEK,
        quote: null,
        ingredientId: null,
        screen: null,
        candidates: null,
        fieldErrors: null,
        currentValues: null,
        actionType: "regenerate_week",
        targetDate: null,
        targetSlot: null,
      },
    ]);
  });
});

describe("B2-19 3~6번: 교체·해제와 줄이 되지 못한 끼니", () => {
  it('3번: "화요일 점심 다른 걸로"는 교체 후보 중 하나로 바꾸는 줄 하나다. 새로 짜기 줄은 붙지 않는다 (예외가 아님)', async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    const model = scriptedModel([
      {
        name: "propose_swap_meal",
        input: { date: "2026-12-08", slot: "lunch", recipeId: null },
      },
    ]);

    const { lines } = proposalOf(await propose(model));

    expect(lines).toHaveLength(1);
    const action = lines[0]?.preview.action;
    expect(action).toMatchObject({ type: "swap_meal", date: "2026-12-08" });
    const view = await viewOf(NEXT_WEEK);
    const meal = view.plan?.days[1]?.meals[0];
    if (meal?.kind !== "recipe") throw new Error("레시피 칸이 아니다");
    expect(
      meal.swapCandidates.map((candidate) => candidate.recipe.id),
    ).toContain(action?.type === "swap_meal" ? action.recipeId : -1);
  });

  it("3번: 후보가 0개면 줄 대신 no_candidates 사유가 온다", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    await test.db
      .update(recipes)
      .set({ isActive: false })
      .where(
        and(
          inArray(recipes.meal, ["lunch", "lunch_dinner"]),
          ne(recipes.name, "두부 김치찌개 + 밥"),
        ),
      );
    const model = scriptedModel([
      {
        name: "propose_swap_meal",
        input: { date: "2026-12-08", slot: "lunch", recipeId: null },
      },
    ]);

    expect(proposalOf(await propose(model))).toEqual({
      lines: [],
      answer: null,
      notes: [
        {
          reason: "no_candidates",
          date: "2026-12-08",
          slot: "lunch",
          weekStart: null,
          quote: null,
          ingredientId: null,
          screen: null,
          candidates: null,
          fieldErrors: null,
          currentValues: null,
          actionType: "swap_meal",
          targetDate: null,
          targetSlot: null,
        },
      ],
    });
  });

  it("4번: 후보가 아닌 메뉴(월요일 점심과 같은 메뉴, 규칙 2)로 교체하라고 하면 not_a_candidate 사유가 온다", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    const model = scriptedModel([
      {
        name: "propose_swap_meal",
        input: {
          date: "2026-12-08",
          slot: "lunch",
          recipeId: await recipeId("lunch", "소고기 안심 + 밥"),
        },
      },
    ]);

    expect(proposalOf(await propose(model)).notes).toEqual([
      {
        reason: "not_a_candidate",
        date: "2026-12-08",
        slot: "lunch",
        weekStart: null,
        quote: null,
        ingredientId: null,
        screen: null,
        candidates: null,
        fieldErrors: null,
        currentValues: null,
        actionType: "swap_meal",
        targetDate: null,
        targetSlot: null,
      },
    ]);
  });

  it('5번: "수요일 저녁 집에서 먹을래"이고 수요일 저녁이 외식이면 해제 줄과 들어갈 메뉴가 온다', async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      days: { ...DAYS, wed: ["제육볶음 + 밥", BANANA_2, "eat_out"] },
    });
    const model = scriptedModel([
      {
        name: "propose_release_meal_out",
        input: { date: "2026-12-09", slot: "dinner" },
      },
    ]);

    const { lines } = proposalOf(await propose(model));

    expect(lines).toHaveLength(1);
    expect(lines[0]?.preview.outcome).toMatchObject({
      ok: true,
      recipe: { name: expect.any(String) },
    });
  });

  it("6번: 치팅 칸 외식과 과거 주 끼니는 목록에 없고 사유로 온다. 받아들인 예외가 없으면 새로 짜기 줄도 없다", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });
    const model = scriptedModel([
      markOut("2026-12-13", "lunch", "eat_out"),
      markOut("2026-12-02", "dinner", "eat_out"),
    ]);

    const result = proposalOf(await propose(model, { today: "2026-12-07" }));

    expect(result.lines).toEqual([]);
    expect(result.notes.map((note) => [note.reason, note.date])).toEqual([
      ["cheat_cell", "2026-12-13"],
      ["past_week", "2026-12-02"],
    ]);
  });
});

describe("B2-19 7번: 알아듣지 못함과 AI 호출 상한", () => {
  it("AI가 도구를 하나도 부르지 않으면 빈 목록과 not_understood 사유. AI 호출은 1번", async () => {
    const model = scriptedModel([]);

    expect(proposalOf(await propose(model))).toEqual({
      lines: [],
      answer: null,
      notes: [
        {
          reason: "not_understood",
          date: null,
          slot: null,
          weekStart: null,
          quote: null,
          ingredientId: null,
          screen: null,
          candidates: null,
          fieldErrors: null,
          currentValues: null,
          actionType: null,
          targetDate: null,
          targetSlot: null,
        },
      ],
    });
    expect(model.requests).toHaveLength(1);
  });

  it("report_unhandled는 그 조각과 함께 사유가 된다 (not_understood, out_of_scope)", async () => {
    const model = scriptedModel([
      {
        name: "report_unhandled",
        input: { reason: "not_understood", quote: "언젠가 외식", screen: null },
      },
      {
        name: "report_unhandled",
        input: {
          reason: "out_of_scope",
          quote: "쿠팡에서 주문해 줘",
          screen: "shopping",
        },
      },
    ]);

    expect(proposalOf(await propose(model)).notes).toEqual([
      {
        reason: "not_understood",
        date: null,
        slot: null,
        weekStart: null,
        quote: "언젠가 외식",
        ingredientId: null,
        screen: null,
        candidates: null,
        fieldErrors: null,
        currentValues: null,
        actionType: null,
        targetDate: null,
        targetSlot: null,
      },
      {
        reason: "out_of_scope",
        date: null,
        slot: null,
        weekStart: null,
        quote: "쿠팡에서 주문해 줘",
        ingredientId: null,
        screen: "shopping",
        candidates: null,
        fieldErrors: null,
        currentValues: null,
        actionType: null,
        targetDate: null,
        targetSlot: null,
      },
    ]);
  });

  it("4번째 응답에도 도구를 부르면 too_many_steps이고 AI는 정확히 4번 불린다 (B2-17 4번). 목록은 없다", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    const again = [markOut("2026-12-10", "dinner", "eat_out")];
    const model = scriptedModel(again, again, again, again, again);

    expect(await propose(model)).toEqual({
      ok: false,
      reason: "too_many_steps",
    });
    expect(model.requests).toHaveLength(MAX_ASSISTANT_CALLS);
  });

  it("3번 안에 끝나면 목록이 오고, 다음 요청에는 앞 응답과 도구 결과(같은 id)가 붙어 간다", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    const model = scriptedModel(
      [markOut("2026-12-10", "dinner", "eat_out")],
      [markOut("2026-12-11", "dinner", "eat_out")],
    );

    const { lines } = proposalOf(await propose(model));

    expect(model.requests).toHaveLength(3);
    const second = model.requests[1]?.messages ?? [];
    const results = second.at(-1)?.content as Anthropic.ToolResultBlockParam[];
    expect(results[0]).toMatchObject({
      type: "tool_result",
      tool_use_id: "tool-0-propose_mark_meal_out",
    });
    expect(JSON.parse(results[0]?.content as string)).toMatchObject({
      ok: true,
    });
    expect(lines.map((line) => line.preview.action.type)).toEqual([
      "mark_meal_out",
      "mark_meal_out",
      "regenerate_week",
    ]);
  });

  it("AI 서비스 오류면 ai_failed, 안전 거절(stop_reason refusal)도 ai_failed다", async () => {
    const failing: AskAssistantModel = async () => {
      throw new AssistantModelError("연결 실패");
    };
    expect(await propose({ askModel: failing })).toEqual({
      ok: false,
      reason: "ai_failed",
    });
    const refusing: AskAssistantModel = async () => ({
      stopReason: "refusal",
      content: [],
      toolUses: [],
    });
    expect(await propose({ askModel: refusing })).toEqual({
      ok: false,
      reason: "ai_failed",
    });
  });

  it("없는 도구 이름이나 틀린 입력은 AI에게 오류로 돌려주고 줄이 되지 않는다", async () => {
    const model = scriptedModel([
      { name: "save_everything", input: {} },
      markOut("12월 9일", "dinner", "eat_out"),
    ]);

    const result = proposalOf(await propose(model));

    expect(result.lines).toEqual([]);
    const results = model.requests[1]?.messages.at(-1)
      ?.content as Anthropic.ToolResultBlockParam[];
    expect(results.map((item) => [item.is_error, item.content])).toEqual([
      [true, JSON.stringify({ ok: false, reason: "unknown_tool" })],
      [true, JSON.stringify({ ok: false, reason: "invalid_input" })],
    ]);
  });

  it("같은 칸을 두 번 시키면 나중 것만 남는다 (외식 → 스킵)", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const model = scriptedModel(
      [markOut("2026-12-10", "dinner", "eat_out")],
      [markOut("2026-12-10", "dinner", "skip")],
    );

    const { lines } = proposalOf(await propose(model));

    expect(lines.map((line) => line.preview.action)).toEqual([
      {
        type: "mark_meal_out",
        date: "2026-12-10",
        slot: "dinner",
        kind: "skip",
      },
    ]);
  });
});

describe("B2-19 8번 (v2 Q30 B): 다음 주 식단이 없을 때는 기억해 두기 줄", () => {
  it('"다음 주 수요일 회식, 금요일 점심 외식": 기억해 두기 두 줄, 초안·새로 짜기 줄 없음. 식단과 기억은 DB에 생기지 않는다', async () => {
    const model = scriptedModel([
      markOut("2026-12-09", "dinner", null),
      markOut("2026-12-11", "lunch", "eat_out"),
    ]);

    const { lines, notes } = proposalOf(await propose(model));

    expect(notes).toEqual([]);
    expect(lines.map((line) => [line.preview.action, line.notices])).toEqual([
      [
        {
          type: "remember_meal_out",
          date: "2026-12-09",
          slot: "dinner",
          kind: null,
        },
        ["choose_out_kind"],
      ],
      [
        {
          type: "remember_meal_out",
          date: "2026-12-11",
          slot: "lunch",
          kind: "eat_out",
        },
        [],
      ],
    ]);
    expect(weekOf(lines[1]?.preview.change ?? null).remembered).toEqual([
      { date: "2026-12-11", slot: "lunch", before: null, after: "eat_out" },
    ]);
    expect((await viewOf(NEXT_WEEK)).plan).toBeNull();
    expect(await getRememberedMeals(TEST_OWNER, NEXT_WEEK, test.db)).toEqual(
      [],
    );
  });

  it("4주 뒤의 주보다 뒤는 too_far_ahead (B-7), 식단이 없는 이번 주는 no_plan(먼저 새로 짜기) 사유다", async () => {
    const model = scriptedModel([
      markOut("2027-01-04", "dinner", "eat_out"),
      markOut("2026-12-03", "dinner", "eat_out"),
    ]);

    const result = proposalOf(await propose(model, { today: "2026-12-02" }));

    expect(result.lines).toEqual([]);
    expect(result.notes.map((note) => [note.reason, note.date])).toEqual([
      ["too_far_ahead", "2027-01-04"],
      ["no_plan", "2026-12-03"],
    ]);
  });
});

describe("B2-19 12번 (Q44): AI에게 주는 문맥의 날짜표", () => {
  it("보고 있는 주의 날짜표가 들어간다: 2026-12-07 주를 보면 목요일은 2026-12-10, 2026-11-30 주를 보면 2026-12-03", async () => {
    const first = scriptedModel([]);
    await propose(first, { today: "2026-12-01", viewedWeek: NEXT_WEEK });
    const second = scriptedModel([]);
    await propose(second, { today: "2026-12-01", viewedWeek: THIS_WEEK });

    const contextOf = (model: typeof first) =>
      String(model.requests[0]?.messages[0]?.content);
    expect(contextOf(first)).toMatch(/보고 있는 주: [^\n]*목 2026-12-10/);
    expect(contextOf(second)).toMatch(/보고 있는 주: [^\n]*목 2026-12-03/);
    expect(contextOf(first)).toContain("오늘: 2026-12-01 (화)");
    expect(contextOf(first)).toMatch(/다음 주: 월 2026-12-07/);
  });

  it("보고 있는 주의 칸·교체 후보와 활성 레시피 id가 문맥에 있고, 문장은 맨 끝에 붙는다", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    const model = scriptedModel([]);
    await propose(model, { text: "수요일 저녁 회식" });

    const context = String(model.requests[0]?.messages[0]?.content);
    expect(context).toContain("보고 있는 주의 식단 (초안):");
    expect(context).toMatch(/2026-12-09\(수\) 저녁: #\d+ 대구 구이 \+ 밥/);
    expect(context).toContain("교체 후보:");
    // B3-23: 레시피는 점심·저녁 묶음 하나에 쓰일 끼니를 붙여 적는다
    expect(context).toMatch(/- 점심·저녁: .*#\d+ 소고기 등심 \+ 밥 \(점심만\)/);
    expect(context.endsWith("문장: 수요일 저녁 회식")).toBe(true);
    // 지시문과 도구는 요청마다 같다 (캐시)
    expect(model.requests[0]?.tools.map((tool) => tool.name)).toContain(
      "report_unhandled",
    );
  });
});
