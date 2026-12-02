import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ingredients } from "../../db/schema.ts";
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
import type { Weekday } from "../../domain/settings.ts";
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

// B2-20 T1 문장 → 할 일 목록: 새로 짜기·확정·장보기 체크·평가. AI 응답은 대본으로 바꿔 끼운다 (실제 호출 없음).

const NEXT_WEEK = "2026-12-07";
const THIS_WEEK = "2026-11-30";
const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";

const DAYS: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "연어 구이 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "eat_out"],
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

function scriptedModel(...turns: readonly (readonly Call[])[]) {
  const requests: Parameters<AskAssistantModel>[0][] = [];
  const askModel: AskAssistantModel = async (request) => {
    requests.push(structuredClone(request));
    const calls = turns[requests.length - 1] ?? [];
    const toolUses = calls.map((call, index) => ({
      id: `t${requests.length}-${index}`,
      name: call.name,
      input: call.input,
    }));
    const reply: ModelReply = {
      stopReason: calls.length === 0 ? "end_turn" : "tool_use",
      content: toolUses.map((use) => ({ type: "tool_use" as const, ...use })),
      toolUses,
    };
    return reply;
  };
  return { askModel, requests };
}

async function propose(
  model: { askModel: AskAssistantModel },
  today = "2026-12-06",
  viewedWeek = NEXT_WEEK,
): Promise<AssistantProposal> {
  const result: CreateAssistantProposalResult = await createAssistantProposal(
    { text: "문장", viewedWeek, selectedDay: null },
    {
      userId: TEST_OWNER,
      db: test.db,
      today,
      askModel: model.askModel,
      seed: () => 3,
    },
  );
  if (!result.ok || !("proposal" in result)) {
    throw new Error(result.ok ? "레시피 초안이 왔다" : result.reason);
  }
  return result.proposal;
}

const empty = {
  date: null,
  slot: null,
  weekStart: null,
  ingredientId: null,
  quote: null,
  screen: null,
  candidates: null,
  fieldErrors: null,
  currentValues: null,
  actionType: null,
  targetDate: null,
  targetSlot: null,
};

async function itemIds(weekStart: string, today: string) {
  const view = await getShoppingListViewForApp(TEST_OWNER, weekStart, test.db, {
    today,
  });
  return new Map(
    (view.list?.categories ?? []).flatMap((group) =>
      group.items.map((item) => [item.name, item.ingredientId] as const),
    ),
  );
}

describe('B2-20 1번: "이번 주 다시 짜 줘"', () => {
  it("보고 있는 주의 새로 짜기 줄이 오고, 외식·스킵 칸은 남는다는 안내 코드(keeps_out_meals)가 붙는다", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    const model = scriptedModel([
      { name: "propose_regenerate_week", input: { weekStart: NEXT_WEEK } },
    ]);

    const { lines, notes } = await propose(model);

    expect(notes).toEqual([]);
    expect(lines.map((line) => [line.preview.action, line.notices])).toEqual([
      [
        {
          type: "regenerate_week",
          weekStart: NEXT_WEEK,
          seed: 3,
          keepPastDays: false,
        },
        ["keeps_out_meals"],
      ],
    ]);
    // 외식 칸(수요일 저녁)과 치팅 칸은 바뀌는 칸에 없다
    const touched = (lines[0]?.preview.change?.[0]?.cells ?? []).map(
      (cell) => `${cell.date} ${cell.slot}`,
    );
    expect(touched).not.toContain("2026-12-09 dinner");
    expect(touched).not.toContain("2026-12-13 lunch");
  });

  it("확정된 주면 줄 대신 confirmed_week 사유가 온다", async () => {
    await insertWeekPlan(test.db, {
      weekStart: NEXT_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const model = scriptedModel([
      { name: "propose_regenerate_week", input: { weekStart: NEXT_WEEK } },
    ]);

    expect(await propose(model)).toEqual({
      lines: [],
      answer: null,
      notes: [
        {
          ...empty,
          reason: "confirmed_week",
          actionType: "regenerate_week",
          weekStart: NEXT_WEEK,
        },
      ],
    });
  });

  it("예외와 다시 짜기를 함께 말하면 새로 짜기 줄은 하나이고, 예외 뒤라 앞선 날을 그대로 두는 줄이 된다 (Q9 B·Q61 A)", async () => {
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });
    const model = scriptedModel([
      { name: "propose_regenerate_week", input: { weekStart: THIS_WEEK } },
      {
        name: "propose_mark_meal_out",
        input: { date: "2026-12-04", slot: "dinner", kind: "eat_out" },
      },
    ]);

    const { lines } = await propose(model, "2026-12-02", THIS_WEEK);

    expect(
      lines.map((line) => [line.preview.action.type, line.notices]),
    ).toEqual([
      ["mark_meal_out", []],
      ["regenerate_week", ["swapped_meals_may_change", "keeps_out_meals"]],
    ]);
    expect(lines[1]?.preview.action).toMatchObject({ keepPastDays: true });
    const dates = (lines[1]?.preview.change?.[0]?.cells ?? []).map(
      (cell) => cell.date,
    );
    expect(dates.every((date) => date >= "2026-12-02")).toBe(true);
  });
});

describe('B2-20 2번: "확정"', () => {
  it("보고 있는 주의 확정 줄이 오고 상태 변화가 초안 → 확정이다", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    const model = scriptedModel([
      { name: "propose_confirm_week", input: { weekStart: NEXT_WEEK } },
    ]);

    const { lines } = await propose(model);

    expect(lines).toHaveLength(1);
    expect(lines[0]?.preview.action).toEqual({
      type: "confirm_week",
      weekStart: NEXT_WEEK,
    });
    expect(lines[0]?.preview.change?.[0]?.status).toEqual({
      before: "draft",
      after: "confirmed",
    });
    expect(
      (
        await getWeekPlanView(TEST_OWNER, NEXT_WEEK, test.db, {
          today: "2026-12-06",
        })
      ).plan?.status,
    ).toBe("draft");
  });

  it("말한 순서와 상관없이 칸 바꾸기 → 새로 짜기 → 확정 → 장보기 체크 순서로 줄이 놓인다", async () => {
    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    const model = scriptedModel([
      { name: "propose_confirm_week", input: { weekStart: NEXT_WEEK } },
      {
        name: "propose_mark_meal_out",
        input: { date: "2026-12-10", slot: "dinner", kind: "skip" },
      },
    ]);

    const { lines } = await propose(model);

    expect(lines.map((line) => line.preview.action.type)).toEqual([
      "mark_meal_out",
      "regenerate_week",
      "confirm_week",
    ]);
  });
});

describe('B2-20 3번: "계란이랑 두부 있어"', () => {
  it("확정된 주의 장보기를 보는 중이면 계란·두부 체크 줄 두 개. 목록에 없는 품목(새우, 치즈)은 사유로 온다", async () => {
    const today = "2026-12-02";
    await insertWeekPlan(test.db, {
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const ids = await itemIds(THIS_WEEK, today);
    const egg = ids.get("계란");
    const tofu = ids.get("두부");
    const model = scriptedModel([
      {
        name: "propose_shopping_check",
        input: { weekStart: THIS_WEEK, ingredientId: egg, haveAtHome: true },
      },
      {
        name: "propose_shopping_check",
        input: { weekStart: THIS_WEEK, ingredientId: tofu, haveAtHome: true },
      },
      {
        name: "report_unhandled",
        input: { reason: "not_on_shopping_list", quote: "치즈", screen: null },
      },
    ]);

    const { lines, notes } = await propose(model, today, THIS_WEEK);

    expect(lines.map((line) => line.preview.change?.[0]?.checks)).toEqual([
      [{ ingredientId: egg, name: "계란", before: false, after: true }],
      [{ ingredientId: tofu, name: "두부", before: false, after: true }],
    ]);
    expect(notes).toEqual([
      { ...empty, reason: "not_on_shopping_list", quote: "치즈" },
    ]);
  });

  it("목록에 없는 재료 id를 부르면 not_on_shopping_list 사유에 그 재료 id가 온다", async () => {
    const today = "2026-12-02";
    await insertWeekPlan(test.db, {
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const [shrimp] = await test.db
      .select({ id: ingredients.id })
      .from(ingredients)
      .where(eq(ingredients.name, "새우"));
    const model = scriptedModel([
      {
        name: "propose_shopping_check",
        input: {
          weekStart: THIS_WEEK,
          ingredientId: shrimp?.id,
          haveAtHome: true,
        },
      },
    ]);

    expect((await propose(model, today, THIS_WEEK)).notes).toEqual([
      {
        ...empty,
        reason: "not_on_shopping_list",
        actionType: "set_shopping_check",
        weekStart: THIS_WEEK,
        ingredientId: shrimp?.id,
      },
    ]);
  });

  it("문맥에 보고 있는 주의 장보기 품목(재료 id·이름·집에 있음)이 들어간다. 확정 전이면 없다고 적힌다", async () => {
    const today = "2026-12-02";
    await insertWeekPlan(test.db, {
      weekStart: THIS_WEEK,
      status: "confirmed",
      days: DAYS,
    });
    const confirmed = scriptedModel([]);
    await propose(confirmed, today, THIS_WEEK);
    const context = String(confirmed.requests[0]?.messages[0]?.content);
    expect(context).toMatch(/보고 있는 주의 장보기 품목: [^\n]*#\d+ 계란/);

    await insertWeekPlan(test.db, { weekStart: NEXT_WEEK, days: DAYS });
    const draft = scriptedModel([]);
    await propose(draft, today, NEXT_WEEK);
    expect(String(draft.requests[0]?.messages[0]?.content)).toContain(
      "보고 있는 주의 장보기 품목: 없음 (확정된 식단이 없다)",
    );
  });
});

describe('B2-20 4번: "어제 저녁 별로였어"', () => {
  it("오늘이 2026-12-02(수)면 2026-12-01 저녁 메뉴에 별로 평가 줄. 평가할 수 없는 끼니(미래, 외식)는 사유", async () => {
    const today = "2026-12-02";
    await insertWeekPlan(test.db, { weekStart: THIS_WEEK, days: DAYS });
    const model = scriptedModel([
      {
        name: "propose_rate_meal",
        input: { date: "2026-12-01", slot: "dinner", rating: "meh" },
      },
      {
        name: "propose_rate_meal",
        input: { date: "2026-12-03", slot: "dinner", rating: "again" },
      },
      {
        name: "propose_rate_meal",
        input: { date: "2026-12-02", slot: "dinner", rating: "again" },
      },
    ]);

    const { lines, notes } = await propose(model, today, THIS_WEEK);

    expect(lines.map((line) => line.preview.change?.[0]?.ratings)).toEqual([
      [{ date: "2026-12-01", slot: "dinner", before: null, after: "meh" }],
    ]);
    expect(notes.map((item) => [item.reason, item.date])).toEqual([
      ["future_meal", "2026-12-03"],
      ["not_recipe_cell", "2026-12-02"],
    ]);
  });
});

describe("B2-20 5번: 범위 밖 문장", () => {
  it("빈 할 일 목록과 out_of_scope 사유, 화면에서 하는 곳이 있으면 그 문구 코드(쿠팡 주문 → shopping), 없으면 null", async () => {
    const model = scriptedModel([
      {
        name: "report_unhandled",
        input: {
          reason: "out_of_scope",
          quote: "쿠팡에서 주문해 줘",
          screen: "shopping",
        },
      },
      {
        name: "report_unhandled",
        input: {
          reason: "out_of_scope",
          quote: "AI 잠금 코드 바꿔 줘",
          screen: null,
        },
      },
    ]);

    expect(await propose(model)).toEqual({
      lines: [],
      answer: null,
      notes: [
        {
          ...empty,
          reason: "out_of_scope",
          quote: "쿠팡에서 주문해 줘",
          screen: "shopping",
          candidates: null,
          fieldErrors: null,
          currentValues: null,
        },
        { ...empty, reason: "out_of_scope", quote: "AI 잠금 코드 바꿔 줘" },
      ],
    });
  });

  it("not_understood에 화면 안내를 붙여 보내도 화면 안내는 out_of_scope에만 남는다", async () => {
    const model = scriptedModel([
      {
        name: "report_unhandled",
        input: { reason: "not_understood", quote: "언젠가", screen: "plan" },
      },
    ]);

    expect((await propose(model)).notes).toEqual([
      { ...empty, reason: "not_understood", quote: "언젠가" },
    ]);
  });
});
