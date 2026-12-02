import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ingredients, recipes } from "../../db/schema.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import { TEST_OWNER } from "../../db/testing/test-owner.ts";
import {
  type AssistantProposal,
  isResolvedAction,
} from "../../domain/assistant-action.ts";
import { getRecipeEditView, setRecipeActive } from "../recipes.ts";
import {
  getSettings,
  getSettingsView,
  saveRatingReminders,
  saveSettings,
} from "../settings.ts";
import { getStapleSettingsView } from "../staples.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../testing/seeded-database.ts";
import { applyAssistantActions } from "./apply.ts";
import {
  type AskAssistantModel,
  createAssistantProposal,
  type ModelReply,
} from "./proposal.ts";
import {
  type AssistantToolContext,
  type AssistantToolResult,
  runAssistantTool,
} from "./tools.ts";

// B2-29 T1 설정 바꾸기·레시피 수정·비활성화. 도구는 AI 없이 직접 부르고(10번), 문장 흐름은 AI 응답 대본으로 본다.

const TODAY = "2026-12-02";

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

const context = (): AssistantToolContext => ({
  userId: TEST_OWNER,
  today: TODAY,
  pending: [],
  db: test.db,
});

function previewOf(result: AssistantToolResult) {
  if (!result.ok) throw new Error(`도구 단계 거절: ${result.reason}`);
  return result.preview;
}

const settings = (input: Record<string, unknown>) =>
  runAssistantTool(
    "propose_update_settings",
    {
      dailyKcal: null,
      dailyProteinG: null,
      cheatWeekday: null,
      cheatSlot: null,
      ...input,
    },
    context(),
  );

const recipe = (input: Record<string, unknown>) =>
  runAssistantTool(
    "propose_update_recipe",
    {
      slot: null,
      newSlot: null,
      name: null,
      mainProtein: null,
      kcal: null,
      proteinG: null,
      carbG: null,
      fatG: null,
      ...input,
    },
    context(),
  );

describe("B2-29 1·2번: 하루 칼로리·단백질 기준", () => {
  it('"칼로리 기준 2,000으로": 하루 칼로리 1,800 → 2,000 줄 하나. DB의 설정은 그대로다', async () => {
    const preview = previewOf(await settings({ dailyKcal: 2000 }));

    expect(preview.action).toEqual({
      type: "save_settings",
      dailyKcal: 2000,
      dailyProteinG: 165,
      cheatWeekday: "sun",
      cheatSlot: "lunch",
    });
    expect(preview.fields).toEqual([
      { field: "dailyKcal", before: 1800, after: 2000 },
    ]);
    expect((await getSettings(TEST_OWNER, test.db)).dailyKcal).toBe(1800);
  });

  it.each([
    [
      "칼로리 999",
      { dailyKcal: 999 },
      [{ field: "dailyKcal", code: "out_of_range" }],
    ],
    [
      "칼로리 5,001",
      { dailyKcal: 5001 },
      [{ field: "dailyKcal", code: "out_of_range" }],
    ],
    [
      "칼로리 1800.5",
      { dailyKcal: 1800.5 },
      [{ field: "dailyKcal", code: "not_integer" }],
    ],
    [
      "단백질 29",
      { dailyProteinG: 29 },
      [{ field: "dailyProteinG", code: "out_of_range" }],
    ],
    [
      "단백질 401",
      { dailyProteinG: 401 },
      [{ field: "dailyProteinG", code: "out_of_range" }],
    ],
  ])(
    "2번: %s는 줄 대신 B2-08과 같은 거절(invalid_input, 항목별 오류)",
    async (_label, input, errors) => {
      const preview = previewOf(await settings(input));
      expect(preview.outcome).toEqual({
        ok: false,
        reason: "invalid_input",
        errors,
      });
    },
  );

  it.each([
    ["칼로리 1,000", { dailyKcal: 1000 }],
    ["칼로리 5,000", { dailyKcal: 5000 }],
    ["단백질 30", { dailyProteinG: 30 }],
    ["단백질 400", { dailyProteinG: 400 }],
  ])("2번: 경계 안쪽 %s는 줄이 된다", async (_label, input) => {
    expect(previewOf(await settings(input)).outcome).toMatchObject({
      ok: true,
    });
  });

  it("2번: 지금 값과 같은 값(칼로리 1,800)이면 줄 대신 already_set. 바꾸려던 항목과 지금 값이 함께 온다 (화면 명세(v2) 18.1)", async () => {
    expect(previewOf(await settings({ dailyKcal: 1800 })).outcome).toEqual({
      ok: false,
      reason: "already_set",
      currentValues: [{ field: "dailyKcal", value: 1800 }],
    });
    // 두 항목을 말했으면 두 항목 (말하지 않은 치팅은 싣지 않는다)
    expect(
      previewOf(await settings({ dailyKcal: 1800, dailyProteinG: 165 }))
        .outcome,
    ).toEqual({
      ok: false,
      reason: "already_set",
      currentValues: [
        { field: "dailyKcal", value: 1800 },
        { field: "dailyProteinG", value: 165 },
      ],
    });
  });

  it("2번: already_set 사유(note)에 currentValues가 실린다. 다른 사유는 null", async () => {
    const { notes } = await propose({
      name: "propose_update_settings",
      input: {
        dailyKcal: 1800,
        dailyProteinG: null,
        cheatWeekday: null,
        cheatSlot: null,
      },
    });
    expect(notes).toEqual([
      expect.objectContaining({
        reason: "already_set",
        currentValues: [{ field: "dailyKcal", value: 1800 }],
        fieldErrors: null,
      }),
    ]);
  });
});

describe("B2-29 3번: 치팅", () => {
  it('"치팅 토요일 저녁으로": 일요일 점심 → 토요일 저녁 줄', async () => {
    const preview = previewOf(
      await settings({ cheatWeekday: "sat", cheatSlot: "dinner" }),
    );
    expect(preview.fields).toEqual([
      { field: "cheatWeekday", before: "sun", after: "sat" },
      { field: "cheatSlot", before: "lunch", after: "dinner" },
    ]);
  });

  it('"치팅 간식으로"면 B2-08 3번 사유(invalid_choice)', async () => {
    expect(previewOf(await settings({ cheatSlot: "snack" })).outcome).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "cheatSlot", code: "invalid_choice" }],
    });
  });
});

describe("B2-29 4·5번: 상시 재고, 싫어하는 재료, 탄수·지방 기준", () => {
  it('"양파 상시 재고에 넣어 줘"는 추가 줄, "김치 상시 재고에서 빼 줘"는 not_removable, 없는 재료는 ingredient_not_found', async () => {
    const onion = previewOf(
      await runAssistantTool(
        "propose_set_staple",
        { ingredientName: "양파", isStaple: true },
        context(),
      ),
    );
    expect(onion.fields).toEqual([
      { field: "isStaple", before: false, after: true },
    ]);
    const kimchi = previewOf(
      await runAssistantTool(
        "propose_set_staple",
        { ingredientName: "김치", isStaple: false },
        context(),
      ),
    );
    expect(kimchi.outcome).toEqual({ ok: false, reason: "not_removable" });
    const cheese = previewOf(
      await runAssistantTool(
        "propose_set_staple",
        { ingredientName: "치즈", isStaple: true },
        context(),
      ),
    );
    expect(cheese.outcome).toEqual({
      ok: false,
      reason: "ingredient_not_found",
    });
    expect(
      (await getStapleSettingsView(TEST_OWNER, test.db)).staples.map(
        (item) => item.name,
      ),
    ).not.toContain("양파");
  });

  it('"싫어하는 재료에 버섯 추가해 줘": 문장의 바뀌기 전 전문과 뒤 전문. 500자를 넘으면 too_long', async () => {
    const before = (await getSettingsView(TEST_OWNER, test.db))
      .dislikedIngredients;
    const after = `${before} 버섯도 싫다.`;
    const preview = previewOf(
      await runAssistantTool(
        "propose_set_disliked_ingredients",
        { text: after },
        context(),
      ),
    );
    expect(preview.fields).toEqual([
      { field: "dislikedIngredients", before, after },
    ]);

    const long = previewOf(
      await runAssistantTool(
        "propose_set_disliked_ingredients",
        { text: "가".repeat(501) },
        context(),
      ),
    );
    expect(long.outcome).toEqual({
      ok: false,
      reason: "invalid_input",
      errors: [{ field: "text", code: "too_long" }],
    });
  });

  it("탄수·지방 기준: 탄수 120 줄, 범위 밖(29)은 B2-10의 out_of_range", async () => {
    const ok = previewOf(
      await runAssistantTool(
        "propose_update_carb_fat_standard",
        { dailyCarbG: 120, dailyFatG: null },
        context(),
      ),
    );
    expect(ok.fields).toEqual([
      { field: "dailyCarbG", before: 150, after: 120 },
    ]);
    const low = previewOf(
      await runAssistantTool(
        "propose_update_carb_fat_standard",
        { dailyCarbG: 29, dailyFatG: null },
        context(),
      ),
    );
    expect(low.outcome).toMatchObject({ ok: false, reason: "invalid_input" });
  });
});

describe("B2-29 6·7·8번: 레시피와 재료", () => {
  it('"소고기 안심 + 밥 칼로리 680으로": 칼로리 650 → 680 줄. 레시피는 그대로다', async () => {
    const preview = previewOf(
      await recipe({ recipeName: "소고기 안심 + 밥", kcal: 680 }),
    );
    expect(preview.fields).toEqual([
      { field: "kcal", before: 650, after: 680 },
    ]);
    expect(preview.action).toMatchObject({
      type: "update_recipe",
      input: { name: "소고기 안심 + 밥", kcal: 680, slot: "lunch" },
    });
  });

  it('"제육볶음 빼 줘"는 비활성화 줄, 비활성 레시피를 "다시 써 줘"면 다시 활성화 줄 (이름은 띄어쓰기를 무시하고 찾는다)', async () => {
    const off = previewOf(
      await runAssistantTool(
        "propose_set_recipe_active",
        { recipeName: "제육 볶음", slot: null, isActive: false },
        context(),
      ),
    );
    expect(off.fields).toEqual([
      { field: "isActive", before: true, after: false },
    ]);

    const [jeyuk] = await test.db
      .select({ id: recipes.id })
      .from(recipes)
      .where(eq(recipes.name, "제육볶음 + 밥"));
    await setRecipeActive(
      TEST_OWNER,
      { recipeId: jeyuk?.id, isActive: false },
      test.db,
    );
    const on = previewOf(
      await runAssistantTool(
        "propose_set_recipe_active",
        { recipeName: "제육볶음 + 밥", slot: null, isActive: true },
        context(),
      ),
    );
    expect(on.fields).toEqual([
      { field: "isActive", before: false, after: true },
    ]);
  });

  it("\"목살 검색어 '돼지 앞다리살'로\"는 재료 목살의 검색어 줄", async () => {
    const preview = previewOf(
      await runAssistantTool(
        "propose_update_ingredient",
        {
          ingredientName: "목살",
          coupangQuery: "돼지 앞다리살",
          changesNutrition: false,
        },
        context(),
      ),
    );
    expect(preview.fields).toEqual([
      {
        field: "coupangQuery",
        before: "돼지 목살 구이용",
        after: "돼지 앞다리살",
      },
    ]);
    const [row] = await test.db
      .select({ query: ingredients.coupangQuery })
      .from(ingredients)
      .where(eq(ingredients.name, "목살"));
    expect(row?.query).toBe("돼지 목살 구이용");
  });

  it("7번: 이름이 여럿에 맞으면(점심·저녁의 돼지 목살 구이 + 밥) 후보 목록이 든 recipe_ambiguous, 없는 이름은 recipe_not_found. 끼니를 말하면 하나로 정해진다", async () => {
    const many = previewOf(await recipe({ recipeName: "목살", kcal: 700 }));
    expect(many.outcome).toEqual({
      ok: false,
      reason: "recipe_ambiguous",
      candidates: [
        { name: "돼지 목살 구이 + 밥", slot: "lunch" },
        { name: "돼지 목살 구이 + 밥", slot: "dinner" },
      ],
    });
    expect(
      previewOf(await recipe({ recipeName: "피자", kcal: 700 })).outcome,
    ).toEqual({ ok: false, reason: "recipe_not_found" });
    expect(
      previewOf(await recipe({ recipeName: "목살", slot: "dinner", kcal: 700 }))
        .outcome,
    ).toMatchObject({ ok: true });
  });

  it("8번: 슬롯을 바꾸라면 B2-07 3번의 slot_locked, 재료 영양 값을 바꾸라면 ingredient_nutrition_locked", async () => {
    expect(
      previewOf(
        // 간식 ↔ 점심·저녁 (B3-23 뒤 제육볶음은 점심·저녁 둘 다라 저녁으로는 그대로다)
        await recipe({ recipeName: "셰이크 2스쿱 + 바나나", newSlot: "lunch" }),
      ).outcome,
    ).toEqual({ ok: false, reason: "slot_locked" });
    expect(
      previewOf(
        await runAssistantTool(
          "propose_update_ingredient",
          {
            ingredientName: "목살",
            coupangQuery: null,
            changesNutrition: true,
          },
          context(),
        ),
      ).outcome,
    ).toEqual({ ok: false, reason: "ingredient_nutrition_locked" });
  });

  it("레시피를 같은 값으로 바꾸라면(칼로리 650 → 650) already_set", async () => {
    expect(
      previewOf(await recipe({ recipeName: "소고기 안심 + 밥", kcal: 650 }))
        .outcome,
    ).toEqual({
      ok: false,
      reason: "already_set",
      currentValues: [{ field: "kcal", value: 650 }],
    });
  });

  it("검색어가 지금과 같으면 already_set에 coupangQuery와 지금 검색어, 같은 상시 재고 상태면 isStaple", async () => {
    expect(
      previewOf(
        await runAssistantTool(
          "propose_update_ingredient",
          {
            ingredientName: "목살",
            coupangQuery: "돼지 목살 구이용",
            changesNutrition: false,
          },
          context(),
        ),
      ).outcome,
    ).toEqual({
      ok: false,
      reason: "already_set",
      currentValues: [{ field: "coupangQuery", value: "돼지 목살 구이용" }],
    });
    expect(
      previewOf(
        await runAssistantTool(
          "propose_set_staple",
          { ingredientName: "김치", isStaple: true },
          context(),
        ),
      ).outcome,
    ).toEqual({
      ok: false,
      reason: "already_set",
      currentValues: [{ field: "isStaple", value: true }],
    });
  });
});

type Call = { name: string; input: Record<string, unknown> };

function model(...turns: readonly (readonly Call[])[]): AskAssistantModel {
  let count = 0;
  return async () => {
    const calls = turns[count] ?? [];
    count += 1;
    const toolUses = calls.map((call, index) => ({
      id: `t${count}-${index}`,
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
}

async function propose(...calls: Call[]): Promise<AssistantProposal> {
  const result = await createAssistantProposal(
    { text: "문장", viewedWeek: "2026-11-30", selectedDay: null },
    { userId: TEST_OWNER, db: test.db, today: TODAY, askModel: model(calls) },
  );
  if (!result.ok || !("proposal" in result)) {
    throw new Error(result.ok ? "레시피 초안이 왔다" : result.reason);
  }
  return result.proposal;
}

const SETTINGS_2000: Call = {
  name: "propose_update_settings",
  input: {
    dailyKcal: 2000,
    dailyProteinG: null,
    cheatWeekday: null,
    cheatSlot: null,
  },
};
const CHEAT_SAT: Call = {
  name: "propose_update_settings",
  input: {
    dailyKcal: null,
    dailyProteinG: null,
    cheatWeekday: "sat",
    cheatSlot: "dinner",
  },
};
const ANSIM_680: Call = {
  name: "propose_update_recipe",
  input: {
    recipeName: "소고기 안심 + 밥",
    slot: null,
    newSlot: null,
    name: null,
    mainProtein: null,
    kcal: 680,
    proteinG: null,
    carbG: null,
    fatG: null,
  },
};

describe("B2-29 9번과 B2-21 11번: 적용", () => {
  it("1·6번 줄(칼로리 2,000, 안심 680)과 3번 줄(치팅 토요일 저녁)을 적용하면 B2-08·B2-07로 읽은 값이 바뀌어 있다", async () => {
    const first = await propose(SETTINGS_2000, ANSIM_680);
    const lines = first.lines.map((line) => {
      const { action, basis } = line.preview;
      if (!isResolvedAction(action) || basis === null) throw new Error("줄");
      return { action, basis };
    });
    expect(
      await applyAssistantActions(
        lines,
        { userId: TEST_OWNER, today: TODAY },
        test.db,
      ),
    ).toEqual({
      ok: true,
      applied: 2,
    });
    const cheat = await propose(CHEAT_SAT);
    const cheatLines = cheat.lines.map((line) => {
      const { action, basis } = line.preview;
      if (!isResolvedAction(action) || basis === null) throw new Error("줄");
      return { action, basis };
    });
    expect(
      await applyAssistantActions(
        cheatLines,
        { userId: TEST_OWNER, today: TODAY },
        test.db,
      ),
    ).toMatchObject({ ok: true });

    expect(await getSettings(TEST_OWNER, test.db)).toEqual({
      dailyKcal: 2000,
      dailyProteinG: 165,
      cheatWeekday: "sat",
      cheatSlot: "dinner",
    });
    const [ansim] = await test.db
      .select({ id: recipes.id })
      .from(recipes)
      .where(eq(recipes.name, "소고기 안심 + 밥"));
    expect(
      (await getRecipeEditView(TEST_OWNER, ansim?.id, test.db))?.recipe.kcal,
    ).toBe(680);
  });

  it("B2-21 11번: 목록을 받은 뒤 설정 화면에서 칼로리를 바꾸면 그 줄은 changed_since_proposal이고 화면에서 바꾼 값을 덮어쓰지 않는다", async () => {
    const proposal = await propose(SETTINGS_2000);
    const lines = proposal.lines.map((line) => {
      const { action, basis } = line.preview;
      if (!isResolvedAction(action) || basis === null) throw new Error("줄");
      return { action, basis };
    });
    await saveSettings(
      TEST_OWNER,
      {
        dailyKcal: 1900,
        dailyProteinG: 165,
        cheatWeekday: "sun",
        cheatSlot: "lunch",
      },
      test.db,
    );

    expect(
      await applyAssistantActions(
        lines,
        { userId: TEST_OWNER, today: TODAY },
        test.db,
      ),
    ).toEqual({
      ok: false,
      reason: "rejected",
      rejected: [{ index: 0, reason: "changed_since_proposal" }],
    });
    expect((await getSettings(TEST_OWNER, test.db)).dailyKcal).toBe(1900);
  });

  it("거절된 설정·레시피 줄은 사유가 된다: 항목별 오류(fieldErrors), 후보(candidates)가 함께 온다", async () => {
    const { lines, notes } = await propose(
      {
        name: "propose_update_settings",
        input: {
          dailyKcal: 999,
          dailyProteinG: null,
          cheatWeekday: null,
          cheatSlot: null,
        },
      },
      { ...ANSIM_680, input: { ...ANSIM_680.input, recipeName: "목살" } },
    );
    expect(lines).toEqual([]);
    expect(notes).toEqual([
      {
        reason: "invalid_input",
        date: null,
        slot: null,
        weekStart: null,
        ingredientId: null,
        quote: null,
        screen: null,
        candidates: null,
        fieldErrors: [{ field: "dailyKcal", code: "out_of_range" }],
        currentValues: null,
        actionType: "save_settings",
        targetDate: null,
        targetSlot: null,
      },
      {
        reason: "recipe_ambiguous",
        date: null,
        slot: null,
        weekStart: null,
        ingredientId: null,
        quote: "목살",
        screen: null,
        candidates: [
          { name: "돼지 목살 구이 + 밥", slot: "lunch" },
          { name: "돼지 목살 구이 + 밥", slot: "dinner" },
        ],
        fieldErrors: null,
        currentValues: null,
        actionType: "update_recipe_by_name",
        targetDate: null,
        targetSlot: null,
      },
    ]);
  });
});

describe("B2-29 4번 (Q39 B): 평가 요청 알림 (B2-35의 값)", () => {
  const reminders = (input: Record<string, unknown>) =>
    runAssistantTool(
      "propose_update_rating_reminders",
      {
        lunchEnabled: null,
        lunchTime: null,
        dinnerEnabled: null,
        dinnerTime: null,
        ...input,
      },
      context(),
    );

  it('"점심 평가 알림 1시로"(13:00)는 점심 시각 14:00 → 13:00 줄, "저녁 평가 알림 꺼 줘"는 저녁 켜짐 true → false 줄 (시각은 그대로)', async () => {
    const lunch = previewOf(await reminders({ lunchTime: "13:00" }));
    expect(lunch.outcome).toMatchObject({ ok: true });
    expect(lunch.fields).toEqual([
      { field: "lunch.time", before: "14:00", after: "13:00" },
    ]);
    const off = previewOf(await reminders({ dinnerEnabled: false }));
    expect(off.fields).toEqual([
      { field: "dinner.enabled", before: true, after: false },
    ]);
    // 미리 보기는 저장하지 않는다
    expect(
      (await getSettingsView(TEST_OWNER, test.db)).ratingReminders,
    ).toEqual({
      lunch: { enabled: true, time: "14:00" },
      dinner: { enabled: true, time: "21:00" },
    });
  });

  it('범위 밖이거나 30분 단위가 아니면 줄 대신 B2-35 3번 사유: "점심 알림 10시로"(10:00)·"저녁 알림 5시 반으로"(17:30)는 out_of_range, "점심 1시 15분"(13:15)은 not_on_step. 경계 11:00·16:00·18:00·23:30은 줄', async () => {
    for (const [input, field, code] of [
      [{ lunchTime: "10:00" }, "lunch.time", "out_of_range"],
      [{ lunchTime: "16:30" }, "lunch.time", "out_of_range"],
      [{ dinnerTime: "17:30" }, "dinner.time", "out_of_range"],
      [{ lunchTime: "13:15" }, "lunch.time", "not_on_step"],
      [{ dinnerTime: "25:00" }, "dinner.time", "invalid_time"],
    ] as const) {
      expect(previewOf(await reminders(input)).outcome).toEqual({
        ok: false,
        reason: "invalid_input",
        errors: [{ field, code }],
      });
    }
    for (const input of [
      { lunchTime: "11:00" },
      { lunchTime: "16:00" },
      { dinnerTime: "18:00" },
      { dinnerTime: "23:30" },
    ]) {
      expect(previewOf(await reminders(input)).outcome).toMatchObject({
        ok: true,
      });
    }
  });

  it("지금 값과 같으면(점심 14:00) already_set, 꺼진 알림을 끄라면 already_set", async () => {
    expect(previewOf(await reminders({ lunchTime: "14:00" })).outcome).toEqual({
      ok: false,
      reason: "already_set",
      currentValues: [{ field: "lunch.time", value: "14:00" }],
    });
    await saveRatingReminders(
      TEST_OWNER,
      {
        lunch: { enabled: true, time: "14:00" },
        dinner: { enabled: false, time: "21:00" },
      },
      test.db,
    );
    expect(
      previewOf(await reminders({ dinnerEnabled: false })).outcome,
    ).toEqual({
      ok: false,
      reason: "already_set",
      currentValues: [{ field: "dinner.enabled", value: false }],
    });
  });

  const LUNCH_13: Call = {
    name: "propose_update_rating_reminders",
    input: {
      lunchEnabled: null,
      lunchTime: "13:00",
      dinnerEnabled: null,
      dinnerTime: null,
    },
  };

  it("문장 흐름과 적용: 줄을 적용하면 B2-35로 읽은 값이 바뀌고, 다른 설정은 그대로다. 사유는 fieldErrors로 온다", async () => {
    const proposal = await propose(LUNCH_13);
    const lines = proposal.lines.map((line) => {
      const { action, basis } = line.preview;
      if (!isResolvedAction(action) || basis === null) throw new Error("줄");
      return { action, basis };
    });
    expect(lines).toHaveLength(1);
    expect(
      await applyAssistantActions(
        lines,
        { userId: TEST_OWNER, today: TODAY },
        test.db,
      ),
    ).toEqual({ ok: true, applied: 1 });
    const view = await getSettingsView(TEST_OWNER, test.db);
    expect(view.ratingReminders).toEqual({
      lunch: { enabled: true, time: "13:00" },
      dinner: { enabled: true, time: "21:00" },
    });
    expect(view.dailyKcal).toBe(1800);

    const refused = await propose({
      ...LUNCH_13,
      input: { ...LUNCH_13.input, lunchTime: null, dinnerTime: "17:30" },
    });
    expect(refused.lines).toEqual([]);
    expect(refused.notes).toMatchObject([
      {
        reason: "invalid_input",
        fieldErrors: [{ field: "dinner.time", code: "out_of_range" }],
      },
    ]);
  });

  it("B2-21 11번: 목록을 받은 뒤 설정 화면에서 알림 시각을 바꾸면 changed_since_proposal이고 화면 값을 덮어쓰지 않는다", async () => {
    const proposal = await propose(LUNCH_13);
    const lines = proposal.lines.map((line) => {
      const { action, basis } = line.preview;
      if (!isResolvedAction(action) || basis === null) throw new Error("줄");
      return { action, basis };
    });
    await saveRatingReminders(
      TEST_OWNER,
      {
        lunch: { enabled: true, time: "15:00" },
        dinner: { enabled: true, time: "21:00" },
      },
      test.db,
    );
    expect(
      await applyAssistantActions(
        lines,
        { userId: TEST_OWNER, today: TODAY },
        test.db,
      ),
    ).toEqual({
      ok: false,
      reason: "rejected",
      rejected: [{ index: 0, reason: "changed_since_proposal" }],
    });
    expect(
      (await getSettingsView(TEST_OWNER, test.db)).ratingReminders.lunch.time,
    ).toBe("15:00");
  });
});
