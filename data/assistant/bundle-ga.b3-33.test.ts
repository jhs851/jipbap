import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recipes, weeklyPlans } from "../../db/schema.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import { TEST_OWNER } from "../../db/testing/test-owner.ts";
import {
  type AssistantActionPreview,
  BUNDLE_GA_CHAT_FEATURE,
  isResolvedAction,
} from "../../domain/assistant-action.ts";
import type { Weekday } from "../../domain/settings.ts";
import { getRecipeTrashView } from "../recipe-trash.ts";
import { getRecipeListView } from "../recipes.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../testing/seeded-database.ts";
import { getWeekPlanView } from "../week-plan.ts";
import { loadSavedWeek } from "../week-store.ts";
import { applyAssistantActions } from "./apply.ts";
import { buildAssistantContext } from "./prompt.ts";
import {
  type AskAssistantModel,
  createAssistantProposal,
  type ModelReply,
} from "./proposal.ts";
import { runAssistantReadTool } from "./read-tools.ts";
import {
  type AssistantToolContext,
  type AssistantToolResult,
  runAssistantTool,
} from "./tools.ts";

// B3-33 대화 입력에 묶음 가 반영. 실제 AI는 부르지 않는다: 도구는 직접 부르고, 문장 흐름은 AI 응답 대본으로 본다.
// 확인할 실제 문장은 docs/api-v3.md 7.4 (QA3-02 때 심바 허락을 받아 한 번에).
// 주 2026-12-07(월)~13(일), 오늘 2026-12-08(화). 수요일 점심 "두부 김치찌개 + 밥"이 두 끼 레시피(처음 끼니).

const TODAY = "2026-12-08";
const WEEK = "2026-12-07";
const WED = "2026-12-09";
const THU = "2026-12-10";
const STEW = "두부 김치찌개 + 밥";
const SHAKE = "셰이크 2스쿱 + 바나나";
const FEATURES = [BUNDLE_GA_CHAT_FEATURE];

const DAYS: Record<Weekday, DaySpec> = {
  mon: ["소고기 등심 + 밥", SHAKE, "돼지 목살 구이 + 밥"],
  tue: ["오징어볶음 + 밥", SHAKE, "닭가슴살 스테이크 + 밥"],
  wed: [STEW, SHAKE, "연어 구이 + 밥"],
  thu: ["소고기 안심 + 밥", SHAKE, "제육볶음 + 밥"],
  fri: ["차돌박이 숙주볶음 + 밥", SHAKE, "대구 구이 + 밥"],
  sat: ["새우 볶음 + 밥", SHAKE, "돼지 목살 구이 + 밥"],
  sun: ["cheat", SHAKE, STEW],
};

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await restoreSeededState(test);
  await test.db.delete(weeklyPlans);
  await insertWeekPlan(test.db, {
    userId: TEST_OWNER,
    weekStart: WEEK,
    days: DAYS,
  });
  await test.db
    .update(recipes)
    .set({ twoMeals: true, kcal: 1400, proteinG: 100 })
    .where(and(eq(recipes.userId, TEST_OWNER), eq(recipes.name, STEW)));
});

afterAll(async () => {
  await test.close();
});

const context = (
  features: readonly string[] = FEATURES,
): AssistantToolContext => ({
  userId: TEST_OWNER,
  today: TODAY,
  pending: [],
  db: test.db,
  features,
});

function previewOf(result: AssistantToolResult): AssistantActionPreview {
  if (!result.ok) throw new Error(`도구 단계 거절: ${result.reason}`);
  return result.preview;
}

async function applyPreview(preview: AssistantActionPreview) {
  if (!isResolvedAction(preview.action) || preview.basis === null) {
    throw new Error("적용할 수 있는 줄이 아니다");
  }
  return applyAssistantActions(
    [{ action: preview.action, basis: preview.basis }],
    { today: TODAY, userId: TEST_OWNER },
    test.db,
  );
}

type Call = { name: string; input: Record<string, unknown> };

function scriptedModel(...turns: readonly (readonly Call[])[]) {
  const requests: Parameters<AskAssistantModel>[0][] = [];
  const askModel: AskAssistantModel = async (request) => {
    requests.push(structuredClone(request));
    const calls = turns[requests.length - 1] ?? [];
    const toolUses = calls.map((call, index) => ({
      id: `tool-${index}-${call.name}`,
      name: call.name,
      input: call.input,
    }));
    return {
      stopReason: calls.length === 0 ? "end_turn" : "tool_use",
      content: toolUses.map((use) => ({ type: "tool_use" as const, ...use })),
      toolUses,
    } satisfies ModelReply;
  };
  return { askModel, requests };
}

describe("B3-33 1번: 휴지통으로 숨기기", () => {
  it('"오징어볶음 레시피 지워 줘" → 휴지통으로 숨기기 줄, 확인 뒤 B3-21 1번처럼 숨겨진다', async () => {
    const preview = previewOf(
      await runAssistantTool(
        "propose_hide_recipe",
        { recipeName: "오징어볶음", slot: null },
        context(),
      ),
    );
    expect(preview.action).toMatchObject({
      type: "set_recipe_hidden",
      hidden: true,
    });
    expect(preview.outcome).toEqual({ ok: true, hidden: true });
    expect(preview.fields).toEqual([
      { field: "hidden", before: false, after: true },
    ]);
    // 미리 보기는 저장하지 않는다
    expect((await getRecipeTrashView(TEST_OWNER, test.db)).recipes).toEqual([]);

    expect(await applyPreview(preview)).toMatchObject({ ok: true });
    expect(
      (await getRecipeTrashView(TEST_OWNER, test.db)).recipes.map(
        (recipe) => recipe.name,
      ),
    ).toEqual(["오징어볶음 + 밥"]);
    const listed = (await getRecipeListView(TEST_OWNER, test.db)).sections
      ?.flatMap((section) => section.recipes)
      .map((recipe) => recipe.name);
    expect(listed).not.toContain("오징어볶음 + 밥");
  });

  it("이미 숨긴 레시피·없는 이름은 recipe_not_found, 같은 이름 쌍(점심만·저녁만)은 끼니 없이 말하면 recipe_ambiguous", async () => {
    await applyPreview(
      previewOf(
        await runAssistantTool(
          "propose_hide_recipe",
          { recipeName: "오징어볶음", slot: null },
          context(),
        ),
      ),
    );
    for (const name of ["오징어볶음", "없는 메뉴"]) {
      expect(
        previewOf(
          await runAssistantTool(
            "propose_hide_recipe",
            { recipeName: name, slot: null },
            context(),
          ),
        ).outcome,
      ).toEqual({ ok: false, reason: "recipe_not_found" });
    }
    expect(
      previewOf(
        await runAssistantTool(
          "propose_hide_recipe",
          { recipeName: "소고기 등심", slot: null },
          context(),
        ),
      ).outcome,
    ).toMatchObject({
      ok: false,
      reason: "recipe_ambiguous",
      candidates: [
        { name: "소고기 등심 + 밥", slot: "lunch" },
        { name: "소고기 등심 + 밥", slot: "dinner" },
      ],
    });
    expect(
      previewOf(
        await runAssistantTool(
          "propose_hide_recipe",
          { recipeName: "소고기 등심", slot: "dinner" },
          context(),
        ),
      ).outcome,
    ).toEqual({ ok: true, hidden: true });
  });

  it('"휴지통에서 완전히 지워 줘"에는 도구가 없어 앱의 휴지통 안내(out_of_scope, recipes 화면)가 온다', async () => {
    const model = scriptedModel([
      {
        name: "report_unhandled",
        input: {
          reason: "out_of_scope",
          quote: "휴지통에서 완전히 지워 줘",
          screen: "recipes",
        },
      },
    ]);
    const result = await createAssistantProposal(
      {
        text: "오징어볶음 휴지통에서 완전히 지워 줘",
        viewedWeek: WEEK,
        selectedDay: null,
        features: FEATURES,
      },
      {
        userId: TEST_OWNER,
        today: TODAY,
        db: test.db,
        askModel: model.askModel,
      },
    );
    expect(result).toMatchObject({
      ok: true,
      proposal: {
        lines: [],
        notes: [{ reason: "out_of_scope", screen: "recipes" }],
      },
    });
    const tools = model.requests[0]?.tools.map((tool) => tool.name) ?? [];
    expect(tools).toContain("propose_hide_recipe");
    expect(tools.some((name) => /purge|restore/.test(name))).toBe(false);
  });
});

describe("B3-33 2·3번: 남은 끼니 고르기", () => {
  it('"김치찌개 남은 거 목요일 저녁에 먹을게" → 남은 끼니 줄과 이틀 연속 경고, 확인 뒤 B3-26 1번과 같다', async () => {
    const preview = previewOf(
      await runAssistantTool(
        "propose_place_leftover",
        {
          date: WED,
          slot: "lunch",
          targetDate: THU,
          targetSlot: "dinner",
        },
        context(),
      ),
    );
    expect(preview.outcome).toMatchObject({
      ok: true,
      warnings: ["consecutive_days"],
      replaced: { name: "제육볶음 + 밥" },
    });
    // 바뀌는 칸: 목요일 저녁 제육볶음 → 두부 김치찌개
    expect(JSON.stringify(preview.change)).toContain(STEW);
    expect(await applyPreview(preview)).toMatchObject({ ok: true });
    const saved = await loadSavedWeek(test.db, TEST_OWNER, WEEK);
    expect(
      saved?.plan.items.find(
        (item) => item.date === THU && item.slot === "dinner",
      ),
    ).toMatchObject({ leftoverOf: { date: WED, slot: "lunch" } });
  });

  it("3번: 처음 끼니가 아닌 메뉴, 넣을 수 없는 칸, 일요일 저녁의 남은 거를 다음 주 월요일에(다음 주 식단이 있어도)는 적용할 일이 없고 이유가 온다", async () => {
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: "2026-12-14",
      days: DAYS,
    });
    const before = await loadSavedWeek(test.db, TEST_OWNER, WEEK);
    for (const [input, reason] of [
      [
        {
          date: THU,
          slot: "dinner",
          targetDate: "2026-12-11",
          targetSlot: "dinner",
        },
        "not_two_meal",
      ],
      [
        {
          date: WED,
          slot: "lunch",
          targetDate: "2026-12-08",
          targetSlot: "dinner",
        },
        "not_after_first_meal",
      ],
      [
        {
          date: WED,
          slot: "lunch",
          targetDate: "2026-12-13",
          targetSlot: "lunch",
        },
        "not_recipe_cell",
      ],
      [
        {
          date: "2026-12-13",
          slot: "dinner",
          targetDate: "2026-12-14",
          targetSlot: "lunch",
        },
        "other_week",
      ],
    ] as const) {
      expect(
        previewOf(
          await runAssistantTool("propose_place_leftover", input, context()),
        ).outcome,
      ).toEqual({ ok: false, reason });
    }
    expect(await loadSavedWeek(test.db, TEST_OWNER, WEEK)).toEqual(before);
  });

  it("문장 흐름: 거절된 남은 끼니 줄은 할 일이 되지 않고 사유(날짜·끼니와 함께)가 온다", async () => {
    const model = scriptedModel([
      {
        name: "propose_place_leftover",
        input: {
          date: "2026-12-13",
          slot: "dinner",
          targetDate: "2026-12-14",
          targetSlot: "lunch",
        },
      },
    ]);
    const result = await createAssistantProposal(
      {
        text: "일요일 김치찌개 남은 거 다음 주 월요일 점심에 먹을게",
        viewedWeek: WEEK,
        selectedDay: null,
        features: FEATURES,
      },
      {
        userId: TEST_OWNER,
        today: TODAY,
        db: test.db,
        askModel: model.askModel,
      },
    );
    expect(result).toMatchObject({
      ok: true,
      proposal: {
        lines: [],
        notes: [
          {
            reason: "other_week",
            actionType: "place_leftover",
            date: "2026-12-13",
            slot: "dinner",
            targetDate: "2026-12-14",
            targetSlot: "lunch",
          },
        ],
      },
    });
  });

  it("거절 사유에 할 일의 종류(actionType)가 붙어 같은 not_recipe_cell도 남은 끼니 넣기와 평가를 가르고, 넣으려던 칸은 남은 끼니 넣기에만 온다", async () => {
    // 월요일 점심을 외식으로 바꿔 지난 끼니의 평가가 not_recipe_cell이 되게 한다
    await test.db.delete(weeklyPlans);
    await insertWeekPlan(test.db, {
      userId: TEST_OWNER,
      weekStart: WEEK,
      days: { ...DAYS, mon: ["eat_out", SHAKE, "돼지 목살 구이 + 밥"] },
    });
    await test.db
      .update(recipes)
      .set({ twoMeals: true })
      .where(and(eq(recipes.userId, TEST_OWNER), eq(recipes.name, STEW)));
    const model = scriptedModel([
      {
        name: "propose_place_leftover",
        input: {
          date: WED,
          slot: "lunch",
          targetDate: "2026-12-13",
          targetSlot: "lunch",
        },
      },
      {
        name: "propose_rate_meal",
        input: { date: WEEK, slot: "lunch", rating: "again" },
      },
    ]);
    const result = await createAssistantProposal(
      {
        text: "김치찌개 남은 거 일요일 점심에 먹고, 월요일 점심 좋았어",
        viewedWeek: WEEK,
        selectedDay: null,
        features: FEATURES,
      },
      {
        userId: TEST_OWNER,
        today: TODAY,
        db: test.db,
        askModel: model.askModel,
      },
    );
    if (!result.ok || !("proposal" in result)) throw new Error("제안이 아니다");
    expect(result.proposal.lines).toEqual([]);
    expect(result.proposal.notes).toEqual([
      expect.objectContaining({
        reason: "not_recipe_cell",
        actionType: "place_leftover",
        date: WED,
        slot: "lunch",
        targetDate: "2026-12-13",
        targetSlot: "lunch",
      }),
      expect.objectContaining({
        reason: "not_recipe_cell",
        actionType: "rate_meal",
        date: WEEK,
        slot: "lunch",
        targetDate: null,
        targetSlot: null,
      }),
    ]);
  });

  it("할 일이 아닌 사유(AI가 알린 것)는 actionType·targetDate·targetSlot이 null이다", async () => {
    const model = scriptedModel([
      {
        name: "report_unhandled",
        input: {
          reason: "out_of_scope",
          quote: "완전히 지워",
          screen: "recipes",
        },
      },
    ]);
    const result = await createAssistantProposal(
      {
        text: "오징어볶음 휴지통에서 완전히 지워 줘",
        viewedWeek: WEEK,
        selectedDay: null,
        features: FEATURES,
      },
      {
        userId: TEST_OWNER,
        today: TODAY,
        db: test.db,
        askModel: model.askModel,
      },
    );
    expect(result).toMatchObject({
      ok: true,
      proposal: {
        notes: [
          {
            reason: "out_of_scope",
            actionType: null,
            targetDate: null,
            targetSlot: null,
          },
        ],
      },
    });
  });
});

describe("B3-33 4번: 숨긴 레시피로 교체", () => {
  it("숨긴 오징어볶음으로 바꾸라면 교체 줄이 거절되고(not_a_candidate), 문맥에는 휴지통 레시피로 적혀 있다", async () => {
    await applyPreview(
      previewOf(
        await runAssistantTool(
          "propose_hide_recipe",
          { recipeName: "오징어볶음", slot: null },
          context(),
        ),
      ),
    );
    const [squid] = await test.db
      .select({ id: recipes.id })
      .from(recipes)
      .where(
        and(
          eq(recipes.userId, TEST_OWNER),
          eq(recipes.name, "오징어볶음 + 밥"),
        ),
      );
    expect(
      previewOf(
        await runAssistantTool(
          "propose_swap_meal",
          { date: THU, slot: "dinner", recipeId: squid?.id },
          context(),
        ),
      ).outcome,
    ).toEqual({ ok: false, reason: "not_a_candidate" });
    const text = await buildAssistantContext(
      { userId: TEST_OWNER, today: TODAY, viewedWeek: WEEK, selectedDay: null },
      test.db,
    );
    expect(text).toContain("휴지통 (새로 넣을 수 없음): 오징어볶음 + 밥");
    // 레시피 목록에는 없고, 이미 든 화요일 점심 칸에는 휴지통 표시가 붙는다
    expect(text).not.toMatch(/#\d+ 오징어볶음 \+ 밥 \((점심|저녁)/);
    expect(text).toMatch(
      /2026-12-08\(화\) 점심: #\d+ 오징어볶음 \+ 밥 \(휴지통\)/,
    );
  });
});

describe("B3-33 5번: 읽기와 문맥에 끼니 여러 개·두 끼", () => {
  it("read_recipes: 둘 다 레시피는 한 번, meals가 점심·저녁, 두 끼 레시피는 한 끼 몫 숫자", async () => {
    const result = await runAssistantReadTool(
      "read_recipes",
      {},
      { userId: TEST_OWNER, today: TODAY, db: test.db },
    );
    if (!result.ok) throw new Error(result.reason);
    const recipesRead = (
      result.data as {
        recipes: {
          name: string;
          meals: string[];
          kcal: number;
          twoMeals: boolean;
        }[];
      }
    ).recipes;
    expect(
      recipesRead.filter((recipe) => recipe.name === "연어 구이 + 밥"),
    ).toEqual([
      expect.objectContaining({ meals: ["lunch", "dinner"], twoMeals: false }),
    ]);
    expect(recipesRead.find((recipe) => recipe.name === STEW)).toMatchObject({
      kcal: 700,
      twoMeals: true,
    });
  });

  it("문맥: 처음 끼니·남은 끼니 칸이 적혀 있다", async () => {
    await applyPreview(
      previewOf(
        await runAssistantTool(
          "propose_place_leftover",
          { date: WED, slot: "lunch", targetDate: THU, targetSlot: "dinner" },
          context(),
        ),
      ),
    );
    const text = await buildAssistantContext(
      { userId: TEST_OWNER, today: TODAY, viewedWeek: WEEK, selectedDay: null },
      test.db,
    );
    expect(text).toContain(`(두 끼, 처음 끼니: 남은 한 끼 → ${THU} 저녁)`);
    expect(text).toContain(`(남은 끼니 칸: ${WED} 점심에 만든 것)`);
    expect(text).toContain("(두 끼, 처음 끼니: 남은 한 끼 아직 넣지 않음)");
    const view = await getWeekPlanView(TEST_OWNER, WEEK, test.db, {
      today: TODAY,
    });
    expect(view.plan).not.toBeNull();
  });
});

describe("옛 앱 빌드: 기능을 알리지 않은 요청", () => {
  it("묶음 가 도구를 AI에게 주지 않고, AI가 불러도 unknown_tool이라 줄이 되지 않는다", async () => {
    expect(
      await runAssistantTool(
        "propose_hide_recipe",
        { recipeName: "오징어볶음", slot: null },
        context([]),
      ),
    ).toEqual({ ok: false, reason: "unknown_tool" });
    const model = scriptedModel([
      {
        name: "propose_place_leftover",
        input: {
          date: WED,
          slot: "lunch",
          targetDate: THU,
          targetSlot: "dinner",
        },
      },
    ]);
    const result = await createAssistantProposal(
      { text: "남은 거 목요일 저녁에", viewedWeek: WEEK, selectedDay: null },
      {
        userId: TEST_OWNER,
        today: TODAY,
        db: test.db,
        askModel: model.askModel,
      },
    );
    const tools = model.requests[0]?.tools.map((tool) => tool.name) ?? [];
    expect(tools).not.toContain("propose_place_leftover");
    expect(tools).not.toContain("propose_hide_recipe");
    expect(result).toMatchObject({ ok: true, proposal: { lines: [] } });
  });
});
