import { and, eq, inArray, notInArray } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ingredients, recipes } from "../../db/schema.ts";
import {
  type DaySpec,
  insertWeekPlan,
} from "../../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import { TEST_OWNER } from "../../db/testing/test-owner.ts";
import {
  type AssistantAction,
  type AssistantActionRequest,
  isResolvedAction,
  type WeekChange,
} from "../../domain/assistant-action.ts";
import { type Slot, servesSlot } from "../../domain/recipe.ts";
import type { Weekday } from "../../domain/settings.ts";
import type { WeekPlanView } from "../../domain/week-plan-view.ts";
import { saveMealRating } from "../meal-rating.ts";
import { getRememberedMeals } from "../remembered-meals.ts";
import { getShoppingListViewForApp } from "../shopping-list.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../testing/seeded-database.ts";
import { menuOf } from "../testing/week-cells.ts";
import { getWeekPlanView } from "../week-plan.ts";
import { loadRecipePool } from "../week-store.ts";
import { runAssistantAction } from "./actions.ts";
import {
  ASSISTANT_TOOLS,
  type AssistantToolContext,
  type AssistantToolResult,
  claudeAssistantTools,
  runAssistantTool,
} from "./tools.ts";

// B2-18 기존 함수를 AI 도구로 열기. AI 서비스 없이 도구를 하나씩 직접 부른다 (4번). 메모리 DB(PGlite).
// 오늘은 2026-12-02(수), 이번 주는 2026-11-30 주다 (B-14 테스트와 같은 한 주).

const TODAY = "2026-12-02";
const THIS_WEEK = "2026-11-30";
const LAST_WEEK = "2026-11-23";
const MON = "2026-11-30";
const TUE = "2026-12-01";
const WED = "2026-12-02";
const THU = "2026-12-03";
const SUN = "2026-12-06";

const BANANA_2 = "셰이크 2스쿱 + 바나나";
const APPLE_2 = "셰이크 2스쿱 + 사과";
const BANANA_1 = "셰이크 1스쿱 + 바나나";

const DAYS: Record<Weekday, DaySpec> = {
  mon: ["소고기 안심 + 밥", BANANA_2, "돼지 목살 구이 + 밥"],
  tue: ["두부 김치찌개 + 밥", APPLE_2, "닭가슴살 스테이크 + 밥"],
  wed: ["제육볶음 + 밥", BANANA_2, "연어 구이 + 밥"],
  thu: ["차돌박이 숙주볶음 + 밥", BANANA_2, "대구 구이 + 밥"],
  fri: ["두부 김치찌개 + 밥", APPLE_2, "소고기 등심 + 밥"],
  sat: ["돼지 목살 구이 + 밥", BANANA_2, "연어 구이 + 밥"],
  sun: ["cheat", BANANA_1, "닭가슴살 스테이크 + 밥"],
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

async function givenWeek(
  options: {
    days?: Partial<Record<Weekday, DaySpec>>;
    weekStart?: string;
    status?: "draft" | "confirmed";
  } = {},
) {
  await insertWeekPlan(test.db, {
    weekStart: options.weekStart ?? THIS_WEEK,
    status: options.status,
    days: { ...DAYS, ...options.days },
  });
}

function context(
  overrides: Partial<AssistantToolContext> = {},
): AssistantToolContext {
  return {
    userId: TEST_OWNER,
    today: TODAY,
    pending: [],
    db: test.db,
    ...overrides,
  };
}

async function view(weekStart = THIS_WEEK): Promise<WeekPlanView> {
  return getWeekPlanView(TEST_OWNER, weekStart, test.db, { today: TODAY });
}

async function recipeId(slot: string, name: string): Promise<number> {
  const found = (await loadRecipePool(test.db, TEST_OWNER)).find(
    (recipe) => servesSlot(recipe.meal, slot as Slot) && recipe.name === name,
  );
  if (found === undefined) throw new Error(`없는 레시피: ${slot} ${name}`);
  return found.id;
}

async function ingredientId(name: string): Promise<number> {
  const [row] = await test.db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(eq(ingredients.name, name));
  if (row === undefined) throw new Error(`없는 재료: ${name}`);
  return row.id;
}

/** 도구 결과에서 미리 본 줄을 꺼낸다. 도구 단계 거절이면 실패. */
function previewOf(result: AssistantToolResult) {
  if (!result.ok) throw new Error(`도구 단계 거절: ${result.reason}`);
  return result.preview;
}

function weekChangeOf(result: AssistantToolResult): WeekChange {
  const { change } = previewOf(result);
  if (change === null || change[0] === undefined) {
    throw new Error("바뀐 것이 없다");
  }
  return change[0];
}

/** 미리 보기 전후로 DB의 그 주가 그대로인지 본다 (3번). */
async function expectUnchanged(
  call: () => Promise<unknown>,
  weekStart = THIS_WEEK,
) {
  const before = await view(weekStart);
  await call();
  expect(await view(weekStart)).toEqual(before);
}

describe("B2-18 1번: 도구 목록과 부르는 기존 함수", () => {
  it("매주 동작 도구 7개가 있고, 각 설명에 부르는 data/ 함수가 적혀 있다", () => {
    const byName = Object.fromEntries(
      ASSISTANT_TOOLS.map((tool) => [tool.name, tool.description]),
    );
    expect(Object.keys(byName)).toEqual([
      "propose_mark_meal_out",
      "propose_swap_meal",
      "propose_release_meal_out",
      "propose_regenerate_week",
      "propose_confirm_week",
      "propose_shopping_check",
      "propose_rate_meal",
      // 설정·레시피 (B2-29)
      "propose_update_settings",
      "propose_update_carb_fat_standard",
      "propose_set_disliked_ingredients",
      "propose_update_rating_reminders",
      "propose_set_staple",
      "propose_update_ingredient",
      "propose_update_recipe",
      "propose_set_recipe_active",
    ]);
    expect(byName.propose_mark_meal_out).toContain("saveMealOut");
    expect(byName.propose_swap_meal).toContain("saveMealSwap");
    expect(byName.propose_release_meal_out).toContain("releaseMealOut");
    expect(byName.propose_regenerate_week).toContain("regenerateWeekPlan");
    expect(byName.propose_confirm_week).toContain("confirmWeekPlan");
    expect(byName.propose_shopping_check).toContain("saveShoppingCheck");
    expect(byName.propose_rate_meal).toContain("saveMealRating");
  });

  it("Claude에 보낼 정의는 strict이고, 스키마가 strict 규칙(추가 항목 없음, 숫자 범위 없음)을 지킨다", () => {
    const tools = claudeAssistantTools();
    expect(tools).toHaveLength(15);
    for (const tool of tools) {
      // 설정·레시피 도구(B2-29)는 strict를 끈다: 요청 하나의 strict 도구에 null·union 항목은 16개까지다
      expect(tool.strict).toBe(
        !tool.name.match(
          /settings|carb_fat|disliked|staple|ingredient|recipe|reminders/,
        ),
      );
      expect(tool.input_schema.type).toBe("object");
      expect(tool.input_schema.additionalProperties).toBe(false);
      const text = JSON.stringify(tool.input_schema);
      expect(text).not.toMatch(/"(minimum|maximum|exclusiveMinimum)"/);
      // strict는 모든 항목이 required여야 한다 (없을 수 있는 값은 null로)
      expect(tool.input_schema.required).toEqual(
        Object.keys(tool.input_schema.properties ?? {}),
      );
    }
  });

  it("없는 도구 이름은 unknown_tool, 모양이 틀린 입력은 invalid_input이고 DB에 닿지 않는다", async () => {
    await givenWeek();
    await expectUnchanged(async () => {
      expect(await runAssistantTool("save_meal", {}, context())).toEqual({
        ok: false,
        reason: "unknown_tool",
      });
      expect(
        await runAssistantTool(
          "propose_mark_meal_out",
          { date: "12월 2일", slot: "dinner", kind: "eat_out" },
          context(),
        ),
      ).toEqual({ ok: false, reason: "invalid_input" });
      expect(
        await runAssistantTool(
          "propose_regenerate_week",
          { weekStart: TUE },
          context(),
        ),
      ).toEqual({ ok: false, reason: "invalid_input" });
    });
  });
});

describe("B2-18 2번: 규칙을 어기는 줄은 기존 함수의 거절 사유로 온다", () => {
  it("치팅 칸을 외식 표시하면 cheat_cell", async () => {
    await givenWeek();
    const preview = previewOf(
      await runAssistantTool(
        "propose_mark_meal_out",
        { date: SUN, slot: "lunch", kind: "eat_out" },
        context(),
      ),
    );
    expect(preview.outcome).toEqual({ ok: false, reason: "cheat_cell" });
    expect(preview.change).toBeNull();
  });

  it("교체 후보에 없는 메뉴(전날 점심과 같은 메뉴, 규칙 2)로 교체하면 not_a_candidate이고 칸은 그대로다", async () => {
    await givenWeek();
    const anshim = await recipeId("lunch", "소고기 안심 + 밥");
    await expectUnchanged(async () => {
      const preview = previewOf(
        await runAssistantTool(
          "propose_swap_meal",
          { date: TUE, slot: "lunch", recipeId: anshim },
          context(),
        ),
      );
      expect(preview.outcome).toEqual({ ok: false, reason: "not_a_candidate" });
    });
  });

  it("과거 주의 끼니는 past_week, 식단이 없는 주는 no_plan", async () => {
    await givenWeek({ weekStart: LAST_WEEK });
    const past = previewOf(
      await runAssistantTool(
        "propose_mark_meal_out",
        { date: "2026-11-25", slot: "dinner", kind: "eat_out" },
        context(),
      ),
    );
    expect(past.outcome).toEqual({ ok: false, reason: "past_week" });
    // 오늘이 든 주(이번 주)에 식단이 없으면 no_plan (식단 없음, 먼저 새로 짜기. B2-19 8번)
    const none = previewOf(
      await runAssistantTool(
        "propose_mark_meal_out",
        { date: THU, slot: "dinner", kind: "eat_out" },
        context(),
      ),
    );
    expect(none.outcome).toEqual({ ok: false, reason: "no_plan" });
  });
});

describe("B2-19 8번 (v2 Q30 B): 식단이 없는 뒤 주의 외식·스킵은 기억해 두기 줄이 된다", () => {
  it("다음 주에 식단이 없으면 remember_meal_out으로 정해지고, 기억 변화가 오며 DB에는 남지 않는다", async () => {
    const result = await runAssistantTool(
      "propose_mark_meal_out",
      { date: "2026-12-09", slot: "dinner", kind: null },
      context(),
    );
    const preview = previewOf(result);
    expect(preview.action).toEqual({
      type: "remember_meal_out",
      date: "2026-12-09",
      slot: "dinner",
      kind: null,
    });
    expect(preview.outcome).toEqual({ ok: true });
    expect(weekChangeOf(result)).toMatchObject({
      weekStart: "2026-12-07",
      status: null,
      cells: [],
      remembered: [
        { date: "2026-12-09", slot: "dinner", before: null, after: "eat_out" },
      ],
    });
    expect(await getRememberedMeals(TEST_OWNER, "2026-12-07", test.db)).toEqual(
      [],
    );
  });

  it("4주 뒤의 주보다 뒤는 too_far_ahead (B-7: 4주 뒤의 주까지 기억), 다음 주의 치팅 칸은 cheat_cell", async () => {
    const far = previewOf(
      await runAssistantTool(
        "propose_mark_meal_out",
        { date: "2027-01-06", slot: "dinner", kind: "eat_out" },
        context(),
      ),
    );
    expect(far.outcome).toEqual({ ok: false, reason: "too_far_ahead" });
    // 경계: 4주 뒤의 주(12-28 주)는 기억해 두기 줄이다
    const last = previewOf(
      await runAssistantTool(
        "propose_mark_meal_out",
        { date: "2027-01-03", slot: "dinner", kind: "eat_out" },
        context(),
      ),
    );
    expect(last.outcome).toMatchObject({ ok: true });
    expect(last.action).toMatchObject({
      type: "remember_meal_out",
      date: "2027-01-03",
    });
    const cheat = previewOf(
      await runAssistantTool(
        "propose_mark_meal_out",
        { date: "2026-12-13", slot: "lunch", kind: "eat_out" },
        context(),
      ),
    );
    expect(cheat.outcome).toEqual({ ok: false, reason: "cheat_cell" });
  });

  it("다음 주에 식단이 있으면 기억이 아니라 바로 표시 줄이다", async () => {
    await givenWeek({ weekStart: "2026-12-07" });
    const preview = previewOf(
      await runAssistantTool(
        "propose_mark_meal_out",
        { date: "2026-12-09", slot: "dinner", kind: "eat_out" },
        context(),
      ),
    );
    expect(preview.action.type).toBe("mark_meal_out");
    expect(preview.outcome).toEqual({ ok: true });
  });

  it("기억해 두기 줄을 고르지 않은 채(kind null) 적용하면 out_kind_not_chosen, 고르면 저장된다", async () => {
    const action = {
      type: "remember_meal_out",
      date: "2026-12-09",
      slot: "dinner",
      kind: null,
    } as const;
    expect(
      await test.db.transaction((tx) =>
        runAssistantAction(tx, action, {
          userId: TEST_OWNER,
          today: TODAY,
          mode: "apply",
        }),
      ),
    ).toEqual({ ok: false, reason: "out_kind_not_chosen" });
    expect(
      await test.db.transaction((tx) =>
        runAssistantAction(
          tx,
          { ...action, kind: "skip" },
          { userId: TEST_OWNER, today: TODAY, mode: "apply" },
        ),
      ),
    ).toEqual({ ok: true });
    expect(
      await getRememberedMeals(TEST_OWNER, "2026-12-07", test.db),
    ).toMatchObject([{ date: "2026-12-09", slot: "dinner", kind: "skip" }]);
  });
});

describe('B2-19 3번: "다른 걸로" 교체 (recipeId null)', () => {
  it("그 칸의 첫 교체 후보로 정해진다", async () => {
    await givenWeek();
    const tueLunch = (await view()).plan?.days[1]?.meals[0];
    if (tueLunch?.kind !== "recipe") throw new Error("레시피 칸이 아니다");
    const first = tueLunch.swapCandidates[0];
    if (first === undefined) throw new Error("후보가 없다");

    const preview = previewOf(
      await runAssistantTool(
        "propose_swap_meal",
        { date: TUE, slot: "lunch", recipeId: null },
        context(),
      ),
    );
    expect(preview.action).toEqual({
      type: "swap_meal",
      date: TUE,
      slot: "lunch",
      recipeId: first.recipe.id,
    });
    expect(preview.outcome).toMatchObject({ ok: true });
  });

  it("후보가 없으면 no_candidates, 치팅 칸은 cheat_cell, 외식 칸은 not_recipe_cell, 식단 없는 칸은 no_plan", async () => {
    // 활성 점심 레시피를 두부 김치찌개 하나만 남기면 화요일 점심(두부 김치찌개)의 교체 후보가 없다
    await givenWeek({ days: { wed: ["제육볶음 + 밥", BANANA_2, "eat_out"] } });
    await test.db
      .update(recipes)
      .set({ isActive: false })
      .where(
        and(
          inArray(recipes.meal, ["lunch", "lunch_dinner"]),
          notInArray(recipes.name, ["두부 김치찌개 + 밥"]),
        ),
      );
    const cases: [string, string, string][] = [
      [TUE, "lunch", "no_candidates"],
      [SUN, "lunch", "cheat_cell"],
      [WED, "dinner", "not_recipe_cell"],
      ["2026-12-09", "lunch", "no_plan"],
    ];
    for (const [date, slot, reason] of cases) {
      const preview = previewOf(
        await runAssistantTool(
          "propose_swap_meal",
          { date, slot, recipeId: null },
          context(),
        ),
      );
      expect(preview.outcome, `${date} ${slot}`).toEqual({ ok: false, reason });
    }
  });
});

describe("B2-18 3번: 도구는 저장하지 않고 바뀌는 칸·합계·장보기만 계산한다", () => {
  it("외식 표시: 그 칸이 레시피 → 외식, 그 날 합계가 줄고, 그 끼니에만 쓰이던 재료(대구)가 빠진다. DB는 그대로", async () => {
    await givenWeek();
    let result: AssistantToolResult | undefined;
    await expectUnchanged(async () => {
      result = await runAssistantTool(
        "propose_mark_meal_out",
        { date: THU, slot: "dinner", kind: "eat_out" },
        context(),
      );
    });
    if (result === undefined) throw new Error("결과 없음");
    expect(previewOf(result).outcome).toEqual({ ok: true });
    const week = weekChangeOf(result);
    expect(week.weekStart).toBe(THIS_WEEK);
    expect(week.status).toBeNull();
    expect(week.cells).toEqual([
      {
        date: THU,
        slot: "dinner",
        before: expect.objectContaining({
          kind: "recipe",
          recipe: expect.objectContaining({ name: "대구 구이 + 밥" }),
        }),
        after: { date: THU, slot: "dinner", kind: "eat_out", recipe: null },
      },
    ]);
    const [day] = week.days;
    expect(day?.date).toBe(THU);
    expect(day?.after?.kcal).toBeLessThan(day?.before?.kcal ?? 0);
    // 대구는 목요일 저녁에만 쓰인다 → 빠진다. 현미밥은 줄어든다.
    expect(week.shopping).toContainEqual({
      ingredientId: await ingredientId("대구(또는 광어)"),
      name: "대구(또는 광어)",
      unit: "g",
      before: 200,
      after: null,
    });
    const rice = week.shopping.find((item) => item.name === "현미밥");
    expect(rice?.after).toBe((rice?.before ?? 0) - 1);
  });

  it("외식인지 스킵인지 없는 줄(kind null, v2 Q43 B)은 미리 보기에서는 외식으로 계산되고, 고르지 않은 채 적용하면 out_kind_not_chosen", async () => {
    await givenWeek();
    const result = await runAssistantTool(
      "propose_mark_meal_out",
      { date: WED, slot: "dinner", kind: null },
      context(),
    );
    expect(previewOf(result).action).toEqual({
      type: "mark_meal_out",
      date: WED,
      slot: "dinner",
      kind: null,
    });
    expect(weekChangeOf(result).cells[0]?.after?.kind).toBe("eat_out");

    const outcome = await test.db.transaction((tx) =>
      runAssistantAction(tx, resolved(previewOf(result).action), {
        userId: TEST_OWNER,
        today: TODAY,
        mode: "apply",
      }),
    );
    expect(outcome).toEqual({ ok: false, reason: "out_kind_not_chosen" });
    expect(menuOf(await view())[`${WED} dinner`]).toBe("연어 구이 + 밥");
  });

  it("교체: 후보로 바꾸면 그 칸이 바뀌고, 결과에 간식 변화가 함께 온다", async () => {
    await givenWeek();
    const tueLunch = (await view()).plan?.days[1]?.meals[0];
    if (tueLunch?.kind !== "recipe") throw new Error("레시피 칸이 아니다");
    const candidate = tueLunch.swapCandidates[0];
    if (candidate === undefined) throw new Error("후보가 없다");

    const result = await runAssistantTool(
      "propose_swap_meal",
      { date: TUE, slot: "lunch", recipeId: candidate.recipe.id },
      context(),
    );
    expect(previewOf(result).outcome).toEqual({
      ok: true,
      snackChange: candidate.snackChange,
    });
    const week = weekChangeOf(result);
    expect(week.cells[0]).toMatchObject({
      date: TUE,
      slot: "lunch",
      before: { recipe: { name: "두부 김치찌개 + 밥" } },
      after: { recipe: { id: candidate.recipe.id } },
    });
    expect(menuOf(await view())[`${TUE} lunch`]).toBe("두부 김치찌개 + 밥");
  });

  it("해제: 외식 칸을 해제하면 들어갈 메뉴가 결과와 바뀌는 칸에 함께 온다", async () => {
    await givenWeek({ days: { wed: ["제육볶음 + 밥", BANANA_2, "eat_out"] } });
    await expectUnchanged(async () => {
      const result = await runAssistantTool(
        "propose_release_meal_out",
        { date: WED, slot: "dinner" },
        context(),
      );
      const { outcome } = previewOf(result);
      if (!outcome.ok || !("recipe" in outcome)) {
        throw new Error("해제 결과가 아니다");
      }
      expect(weekChangeOf(result).cells).toContainEqual(
        expect.objectContaining({
          date: WED,
          slot: "dinner",
          before: expect.objectContaining({ kind: "eat_out" }),
          after: expect.objectContaining({ recipe: outcome.recipe }),
        }),
      );
    });
  });

  it("해제: 외식 칸이 아니면 not_marked_out", async () => {
    await givenWeek();
    const preview = previewOf(
      await runAssistantTool(
        "propose_release_meal_out",
        { date: WED, slot: "dinner" },
        context(),
      ),
    );
    expect(preview.outcome).toEqual({ ok: false, reason: "not_marked_out" });
  });

  it("새로 짜기: 외식 칸은 남고 나머지가 새 메뉴다. 줄에 시드가 실린다. 확정된 주는 confirmed_week", async () => {
    await givenWeek({ days: { wed: ["제육볶음 + 밥", BANANA_2, "eat_out"] } });
    const result = await runAssistantTool(
      "propose_regenerate_week",
      { weekStart: THIS_WEEK },
      context({ seed: () => 7 }),
    );
    const preview = previewOf(result);
    expect(preview.action).toEqual({
      type: "regenerate_week",
      weekStart: THIS_WEEK,
      seed: 7,
      keepPastDays: false,
    });
    expect(preview.outcome).toMatchObject({ ok: true });
    const week = weekChangeOf(result);
    expect(
      week.cells.some((cell) => cell.date === WED && cell.slot === "dinner"),
    ).toBe(false);
    expect(
      week.cells.some((cell) => cell.date === SUN && cell.slot === "lunch"),
    ).toBe(false);
    expect(menuOf(await view())[`${MON} lunch`]).toBe("소고기 안심 + 밥");

    await givenWeek({ status: "confirmed" });
    const confirmed = previewOf(
      await runAssistantTool(
        "propose_regenerate_week",
        { weekStart: THIS_WEEK },
        context(),
      ),
    );
    expect(confirmed.outcome).toEqual({ ok: false, reason: "confirmed_week" });
  });

  it("확정: 상태가 초안 → 확정으로 바뀌고 칸은 그대로다. 식단이 없으면 no_plan", async () => {
    await givenWeek();
    const result = await runAssistantTool(
      "propose_confirm_week",
      { weekStart: THIS_WEEK },
      context(),
    );
    const week = weekChangeOf(result);
    expect(week.status).toEqual({ before: "draft", after: "confirmed" });
    expect(week.cells).toEqual([]);
    expect((await view()).plan?.status).toBe("draft");

    const none = previewOf(
      await runAssistantTool(
        "propose_confirm_week",
        { weekStart: "2026-12-07" },
        context(),
      ),
    );
    expect(none.outcome).toEqual({ ok: false, reason: "no_plan" });
  });

  it("장보기 체크: 목록의 품목은 체크 변화가 오고 저장되지 않는다. 목록에 없는 품목은 not_on_shopping_list, 초안뿐이면 no_confirmed_plan", async () => {
    await givenWeek({ status: "confirmed" });
    const egg = await ingredientId("계란");
    const result = await runAssistantTool(
      "propose_shopping_check",
      { weekStart: THIS_WEEK, ingredientId: egg, haveAtHome: true },
      context(),
    );
    expect(previewOf(result).outcome).toEqual({ ok: true });
    expect(weekChangeOf(result).checks).toEqual([
      { ingredientId: egg, name: "계란", before: false, after: true },
    ]);
    const list = await getShoppingListViewForApp(
      TEST_OWNER,
      THIS_WEEK,
      test.db,
      {
        today: TODAY,
      },
    );
    const eggItem = list.list?.categories
      .flatMap((group) => group.items)
      .find((item) => item.ingredientId === egg);
    expect(eggItem?.haveAtHome).toBe(false);

    const shrimp = previewOf(
      await runAssistantTool(
        "propose_shopping_check",
        {
          weekStart: THIS_WEEK,
          ingredientId: await ingredientId("새우"),
          haveAtHome: true,
        },
        context(),
      ),
    );
    expect(shrimp.outcome).toEqual({
      ok: false,
      reason: "not_on_shopping_list",
    });

    await givenWeek({ status: "draft" });
    const draft = previewOf(
      await runAssistantTool(
        "propose_shopping_check",
        { weekStart: THIS_WEEK, ingredientId: egg, haveAtHome: true },
        context(),
      ),
    );
    expect(draft.outcome).toEqual({ ok: false, reason: "no_confirmed_plan" });
  });

  it("평가: 지난 끼니에 별로가 붙는 변화가 오고 저장되지 않는다. 미래 끼니는 future_meal, 간식은 snack_not_rated", async () => {
    await givenWeek();
    await expectUnchanged(async () => {
      const result = await runAssistantTool(
        "propose_rate_meal",
        { date: TUE, slot: "dinner", rating: "meh" },
        context(),
      );
      expect(previewOf(result).outcome).toEqual({ ok: true, rating: "meh" });
      expect(weekChangeOf(result).ratings).toEqual([
        { date: TUE, slot: "dinner", before: null, after: "meh" },
      ]);
    });
    const future = previewOf(
      await runAssistantTool(
        "propose_rate_meal",
        { date: THU, slot: "dinner", rating: "again" },
        context(),
      ),
    );
    expect(future.outcome).toEqual({ ok: false, reason: "future_meal" });
    const snack = previewOf(
      await runAssistantTool(
        "propose_rate_meal",
        { date: TUE, slot: "snack", rating: "again" },
        context(),
      ),
    );
    expect(snack.outcome).toEqual({ ok: false, reason: "snack_not_rated" });
  });

  it("앞서 받아들인 줄(pending) 위에서 돈다: 외식 두 줄 뒤의 새로 짜기는 그 두 칸을 바꾸지 않는다 (v2 Q9 B)", async () => {
    await givenWeek();
    const pending: AssistantAction[] = [
      { type: "mark_meal_out", date: WED, slot: "dinner", kind: null },
      {
        type: "mark_meal_out",
        date: "2026-12-05",
        slot: "lunch",
        kind: "eat_out",
      },
    ];
    await expectUnchanged(async () => {
      const result = await runAssistantTool(
        "propose_regenerate_week",
        { weekStart: THIS_WEEK },
        context({ pending, seed: () => 3 }),
      );
      const week = weekChangeOf(result);
      const touched = week.cells.map((cell) => `${cell.date} ${cell.slot}`);
      expect(touched).not.toContain(`${WED} dinner`);
      expect(touched).not.toContain("2026-12-05 lunch");
      expect(touched).not.toContain(`${SUN} lunch`);
      // 바뀐 칸의 앞 상태는 외식 두 줄을 적용한 뒤의 상태다
      for (const cell of week.cells) {
        expect(cell.before?.kind).toBe("recipe");
      }
    });
  });
});

describe("B2-18 5번: 새로 짜기 미리 보기의 메뉴가 적용 때 저장되는 메뉴와 같다", () => {
  it("같은 상태에서 미리 본 줄(시드 포함)을 적용하면 칸마다 미리 본 메뉴가 저장된다", async () => {
    await givenWeek({ days: { wed: ["제육볶음 + 밥", BANANA_2, "eat_out"] } });
    const result = await runAssistantTool(
      "propose_regenerate_week",
      { weekStart: THIS_WEEK },
      context(),
    );
    const preview = previewOf(result);
    const shownAfter = new Map(
      weekChangeOf(result).cells.map((cell) => [
        `${cell.date} ${cell.slot}`,
        cell.after?.kind === "recipe"
          ? cell.after.recipe?.name
          : cell.after?.kind,
      ]),
    );
    const before = menuOf(await view());

    // B2-21의 적용과 같은 길: 같은 줄을 기존 함수로, 이번에는 커밋한다
    const outcome = await test.db.transaction((tx) =>
      runAssistantAction(tx, resolved(preview.action), {
        userId: TEST_OWNER,
        today: TODAY,
        mode: "apply",
      }),
    );
    expect(outcome).toEqual(preview.outcome);

    const saved = menuOf(await view());
    for (const [key, menu] of Object.entries(saved)) {
      expect(menu, key).toBe(shownAfter.get(key) ?? before[key]);
    }
  });

  it("시드를 바꿔 여러 번 해도 미리 본 메뉴와 저장된 메뉴가 같다", async () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      await givenWeek();
      const result = await runAssistantTool(
        "propose_regenerate_week",
        { weekStart: THIS_WEEK },
        context({ seed: () => seed }),
      );
      const before = menuOf(await view());
      const shown = { ...before };
      for (const cell of weekChangeOf(result).cells) {
        shown[`${cell.date} ${cell.slot}`] =
          cell.after?.recipe?.name ?? cell.after?.kind ?? "";
      }
      await test.db.transaction((tx) =>
        runAssistantAction(tx, resolved(previewOf(result).action), {
          userId: TEST_OWNER,
          today: TODAY,
          mode: "apply",
        }),
      );
      expect(menuOf(await view()), `seed ${seed}`).toEqual(shown);
    }
  });
});

describe("B2-18 경계: 상태와 값의 끝", () => {
  it("이미 외식인 칸을 다시 외식: 성공이고 바뀐 것이 없다(change 빈 배열). 외식 → 스킵은 칸만 바뀌고 장보기는 그대로", async () => {
    await givenWeek({ days: { wed: ["제육볶음 + 밥", BANANA_2, "eat_out"] } });
    const same = previewOf(
      await runAssistantTool(
        "propose_mark_meal_out",
        { date: WED, slot: "dinner", kind: "eat_out" },
        context(),
      ),
    );
    expect(same.outcome).toEqual({ ok: true });
    expect(same.change).toEqual([]);

    const skip = await runAssistantTool(
      "propose_mark_meal_out",
      { date: WED, slot: "dinner", kind: "skip" },
      context(),
    );
    const week = weekChangeOf(skip);
    expect(week.cells).toEqual([
      {
        date: WED,
        slot: "dinner",
        before: { date: WED, slot: "dinner", kind: "eat_out", recipe: null },
        after: { date: WED, slot: "dinner", kind: "skip", recipe: null },
      },
    ]);
    expect(week.shopping).toEqual([]);
  });

  it("확정된 주의 외식 표시도 같은 변화가 오고 확정 상태는 그대로다 (v2 Q9 B: 확정된 주는 표시만)", async () => {
    await givenWeek({ status: "confirmed" });
    const week = weekChangeOf(
      await runAssistantTool(
        "propose_mark_meal_out",
        { date: THU, slot: "dinner", kind: "skip" },
        context(),
      ),
    );
    expect(week.status).toBeNull();
    expect(week.shopping.map((item) => item.name)).toContain("대구(또는 광어)");
    expect((await view()).plan?.status).toBe("confirmed");
  });

  it("간식이 함께 바뀌는 교체는 간식 칸도 바뀌는 칸에 들어 있다 (B-14의 간식 함께 바뀜 식단)", async () => {
    await givenWeek({
      days: {
        tue: [
          "돼지 목살 구이 + 밥",
          "셰이크 1스쿱 + 삶은 계란",
          "소고기 등심 + 밥",
        ],
        wed: ["제육볶음 + 밥", BANANA_2, "닭가슴살 스테이크 + 밥"],
        fri: ["오징어볶음 + 밥", APPLE_2, "소고기 등심 + 밥"],
      },
    });
    const loaded = await view();
    const found = loaded.plan?.days
      .flatMap((day) => day.meals)
      .flatMap((meal) =>
        meal.kind === "recipe" && meal.locked === null
          ? meal.swapCandidates
              .filter((candidate) => candidate.snackChange !== null)
              .map((candidate) => ({ meal, candidate }))
          : [],
      )[0];
    if (found === undefined) throw new Error("간식이 함께 바뀌는 후보가 없다");
    const { meal, candidate } = found;
    const week = weekChangeOf(
      await runAssistantTool(
        "propose_swap_meal",
        { date: meal.date, slot: meal.slot, recipeId: candidate.recipe.id },
        context(),
      ),
    );
    expect(week.cells).toHaveLength(2);
    expect(week.cells).toContainEqual(
      expect.objectContaining({
        date: meal.date,
        slot: "snack",
        before: expect.objectContaining({
          recipe: candidate.snackChange?.from,
        }),
        after: expect.objectContaining({ recipe: candidate.snackChange?.to }),
      }),
    );
  });

  it("식단이 없는 주의 새로 짜기: 상태가 없음 → 초안, 21칸 모두 before가 null이고 장보기가 새로 생긴다. DB에는 식단이 생기지 않는다", async () => {
    const next = "2026-12-07";
    const result = await runAssistantTool(
      "propose_regenerate_week",
      { weekStart: next },
      context({ seed: () => 11 }),
    );
    const week = weekChangeOf(result);
    expect(week.status).toEqual({ before: null, after: "draft" });
    expect(week.cells).toHaveLength(21);
    expect(week.cells.every((cell) => cell.before === null)).toBe(true);
    expect(week.days).toHaveLength(7);
    expect(week.shopping.length).toBeGreaterThan(0);
    expect(week.shopping.every((item) => item.before === null)).toBe(true);
    expect((await view(next)).plan).toBeNull();
  });

  it("평가: 오늘(수) 저녁은 평가할 수 있다. 붙어 있던 평가를 null로 지우면 before meh → after null. 과거 주는 past_week", async () => {
    await givenWeek();
    await givenWeek({ weekStart: LAST_WEEK });
    const today = previewOf(
      await runAssistantTool(
        "propose_rate_meal",
        { date: WED, slot: "dinner", rating: "again" },
        context(),
      ),
    );
    expect(today.outcome).toEqual({ ok: true, rating: "again" });

    await saveMealRating(
      TEST_OWNER,
      { date: TUE, slot: "dinner", rating: "meh" },
      test.db,
      { today: TODAY },
    );
    const cleared = await runAssistantTool(
      "propose_rate_meal",
      { date: TUE, slot: "dinner", rating: null },
      context(),
    );
    expect(previewOf(cleared).outcome).toEqual({ ok: true });
    expect(weekChangeOf(cleared).ratings).toEqual([
      { date: TUE, slot: "dinner", before: "meh", after: null },
    ]);
    expect(
      (await view()).plan?.days[1]?.meals.find((meal) => meal.slot === "dinner")
        ?.rating,
    ).toBe("meh");

    const past = previewOf(
      await runAssistantTool(
        "propose_rate_meal",
        { date: "2026-11-24", slot: "dinner", rating: "meh" },
        context(),
      ),
    );
    expect(past.outcome).toEqual({ ok: false, reason: "past_week" });
  });

  it("장보기 체크: 상시 재고(김치, 수량 없음)도 목록에 있으므로 체크할 수 있다. 과거 주는 past_week", async () => {
    await givenWeek({ status: "confirmed" });
    await givenWeek({ weekStart: LAST_WEEK, status: "confirmed" });
    const kimchi = await ingredientId("김치");
    const result = await runAssistantTool(
      "propose_shopping_check",
      { weekStart: THIS_WEEK, ingredientId: kimchi, haveAtHome: true },
      context(),
    );
    expect(weekChangeOf(result).checks).toEqual([
      { ingredientId: kimchi, name: "김치", before: false, after: true },
    ]);
    const past = previewOf(
      await runAssistantTool(
        "propose_shopping_check",
        { weekStart: LAST_WEEK, ingredientId: kimchi, haveAtHome: true },
        context(),
      ),
    );
    expect(past.outcome).toEqual({ ok: false, reason: "past_week" });
  });

  it("앞 줄이 거절되면 그 줄은 아무것도 바꾸지 않고 뒤 줄은 원래 상태에서 돈다", async () => {
    await givenWeek();
    const result = await runAssistantTool(
      "propose_mark_meal_out",
      { date: THU, slot: "dinner", kind: "eat_out" },
      context({
        pending: [
          { type: "mark_meal_out", date: SUN, slot: "lunch", kind: "skip" },
        ],
      }),
    );
    expect(weekChangeOf(result).cells).toHaveLength(1);
  });
});

/** 미리 본 줄을 적용용 할 일로 꺼낸다 (정해지지 않은 줄이면 테스트 실패). */
function resolved(request: AssistantActionRequest): AssistantAction {
  if (!isResolvedAction(request)) throw new Error("정해지지 않은 줄이다");
  return request;
}
