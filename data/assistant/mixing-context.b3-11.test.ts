import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { insertWeekPlan } from "../../db/testing/insert-week-plan.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import {
  copyRecipesToUser,
  insertApprovedUser,
  TEST_OWNER,
} from "../../db/testing/test-owner.ts";
import type { UserId } from "../../domain/account.ts";
import { addRecipe, getRecipeFormIngredients } from "../recipes.ts";
import { rememberMealOut } from "../remembered-meals.ts";
import {
  getSettingsView,
  saveDislikedIngredients,
  saveSettings,
} from "../settings.ts";
import { createSeededDatabase } from "../testing/seeded-database.ts";
import {
  type AskAssistantModel,
  createAssistantProposal,
  type ModelReply,
} from "./proposal.ts";
import { runSettingsAction } from "./settings-actions.ts";

// B3-11 2번: AI에게 보내는 내용(문맥 프롬프트와 읽기 도구 결과)에 다른 계정의 레시피·설정·기억이 들어가지 않는다.
// X(TEST_OWNER)에게만 있는 레시피 이름·재료 이름·싫어하는 재료 문장·하루 칼로리·기억해 둔 외식을 만들고,
// Y로 대화 입력을 부른다. 가짜 AI는 읽기 도구를 모두 부른 뒤 답한다. AI가 받은 요청 전체에 X의 값이 없는지 본다.

const TODAY = "2026-12-02"; // 수
const THIS_WEEK = "2026-11-30";
const NEXT_WEEK = "2026-12-07";
const Y = "mixing-context-y" as UserId;

const X_RECIPE = "엑스만의 비밀 덮밥";
const X_INGREDIENT = "엑스전용 향신료";
const X_DISLIKED = "엑스는 고수와 셀러리를 싫어함";
const X_DAILY_KCAL = 2345;

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
  await insertApprovedUser(test.db, Y);
  await copyRecipesToUser(test.db, TEST_OWNER, Y, " (Y)");

  const rice = (await getRecipeFormIngredients(TEST_OWNER, test.db)).find(
    (item) => item.name === "현미밥",
  );
  if (rice === undefined) throw new Error("현미밥이 없다");
  const added = await addRecipe(
    TEST_OWNER,
    {
      slot: "dinner",
      name: X_RECIPE,
      mainProtein: "pork",
      kcal: 700,
      proteinG: 50,
      ingredients: [
        { kind: "existing", ingredientId: rice.id, amount: 1 },
        {
          kind: "new",
          name: X_INGREDIENT,
          category: "veg_seasoning",
          unit: "g",
          amount: 5,
          coupangQuery: "",
        },
      ],
    },
    test.db,
  );
  if (!added.ok) throw new Error(JSON.stringify(added));
  await saveDislikedIngredients(TEST_OWNER, { text: X_DISLIKED }, test.db);
  await saveSettings(
    TEST_OWNER,
    {
      dailyKcal: X_DAILY_KCAL,
      dailyProteinG: 165,
      cheatWeekday: "sun",
      cheatSlot: "lunch",
    },
    test.db,
  );
  // X의 이번 주 식단(X의 레시피)과 다음 주 기억해 둔 외식
  await insertWeekPlan(test.db, {
    userId: TEST_OWNER,
    weekStart: THIS_WEEK,
    status: "confirmed",
    days: Object.fromEntries(
      (["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const).map(
        (weekday) => [
          weekday,
          ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", X_RECIPE],
        ],
      ),
    ) as never,
  });
  const remembered = await rememberMealOut(
    TEST_OWNER,
    { date: "2026-12-11", slot: "dinner", kind: "eat_out" },
    test.db,
    { today: TODAY },
  );
  expect(remembered).toEqual({ ok: true });
});

afterAll(async () => {
  await test.close();
});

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

const READ_EVERYTHING: readonly Call[] = [
  { name: "read_week_plan", input: { weekStart: THIS_WEEK } },
  { name: "read_shopping_list", input: { weekStart: THIS_WEEK } },
  { name: "read_recipes", input: {} },
  { name: "read_meal_ratings", input: {} },
  { name: "read_remembered_meals", input: { weekStart: NEXT_WEEK } },
  { name: "read_settings", input: {} },
  {
    name: "read_ingredient_nutrition",
    input: { ingredientName: "전용 향신료", amount: null },
  },
];

describe("B3-11 2번: Y의 대화 입력이 AI에게 보내는 내용에 X의 데이터가 없다", () => {
  it("문맥 프롬프트와 읽기 도구 7개의 결과에 X의 레시피·재료·설정 문장·칼로리·기억이 없다", async () => {
    const requests: Parameters<AskAssistantModel>[0][] = [];
    const askModel: AskAssistantModel = async (request) => {
      requests.push(structuredClone(request));
      return reply(
        requests.length === 1
          ? READ_EVERYTHING
          : [{ name: "answer_question", input: { text: "알려 드렸어요" } }],
      );
    };
    await createAssistantProposal(
      {
        text: "이번 주 식단과 설정을 알려 줘",
        viewedWeek: THIS_WEEK,
        selectedDay: null,
      },
      { userId: Y, db: test.db, today: TODAY, askModel },
    );

    expect(requests.length).toBeGreaterThanOrEqual(2);
    const sent = JSON.stringify(requests);
    // 읽기 도구가 실제로 불렸고 Y의 값이 돌아왔다 (빈 결과로 통과하지 않게)
    expect(sent).toContain("tool_result");
    expect(sent).toContain("닭가슴살 (Y)");
    for (const leaked of [
      X_RECIPE,
      X_INGREDIENT,
      X_DISLIKED,
      String(X_DAILY_KCAL),
    ]) {
      expect(sent, leaked).not.toContain(leaked);
    }
    // 기억해 둔 일정: X의 다음 주 금요일 외식이 Y의 읽기 결과에 없다 (날짜는 문맥의 날짜 표에도 있어서 결과 블록을 직접 본다)
    const remembered = JSON.stringify(
      requests[1]?.messages.flatMap((message) =>
        typeof message.content === "string"
          ? []
          : message.content.filter(
              (block) =>
                block.type === "tool_result" &&
                block.tool_use_id === "tool-4-read_remembered_meals",
            ),
      ),
    );
    expect(remembered).toContain("meals");
    expect(remembered).not.toContain("2026-12-11");
  });
});

describe("B3-11 1번: 설정 쓰기는 그 사람의 줄만", () => {
  it("AI 설정 줄(save_settings)을 Y로 돌리면 Y의 설정만 바뀐다", async () => {
    const xBefore = await getSettingsView(TEST_OWNER, test.db);
    const outcome = await test.db.transaction((tx) =>
      runSettingsAction(tx, Y, {
        type: "save_settings",
        dailyKcal: 1900,
        dailyProteinG: 170,
        cheatWeekday: "sat",
        cheatSlot: "dinner",
      }),
    );
    expect(outcome.ok).toBe(true);
    expect((await getSettingsView(Y, test.db)).dailyKcal).toBe(1900);
    expect(await getSettingsView(TEST_OWNER, test.db)).toEqual(xBefore);
  });
});
