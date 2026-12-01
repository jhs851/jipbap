import { eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
} from "vitest";
import { ingredients } from "../../db/schema.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import { TEST_OWNER } from "../../db/testing/test-owner.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../testing/seeded-database.ts";
import {
  type AskAssistantModel,
  createAssistantProposal,
  type ModelReply,
} from "./proposal.ts";
import { runAssistantReadTool } from "./read-tools.ts";

// 묻는 말에 답하기: 재료 영양 정보 (2026-11-30 심바 지시, api-v2 10.11). 재료 표(B2-26)의 값만 읽는다. AI는 가짜.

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

async function read(ingredientName: string, amount: number | null = null) {
  const result = await runAssistantReadTool(
    "read_ingredient_nutrition",
    { ingredientName, amount },
    { userId: TEST_OWNER, today: TODAY, db: test.db },
  );
  if (!result.ok) throw new Error(result.reason);
  return result.data as {
    query: string;
    ingredients: {
      name: string;
      unit: string | null;
      noAmount: boolean;
      perBasis: Record<string, unknown> | null;
      source: string | null;
      forAmount: Record<string, unknown> | null;
    }[];
  };
}

describe("read_ingredient_nutrition (도구를 AI 없이 직접 부름)", () => {
  it("두부: 1모당 네 값과 출처(재료 표 그대로). 분량을 묻지 않으면 forAmount는 null", async () => {
    const data = await read("두부");
    expect(data.ingredients).toHaveLength(1);
    expect(data.ingredients[0]).toMatchObject({
      name: "두부",
      unit: "모",
      noAmount: false,
      perBasis: {
        basisAmount: 1,
        basisUnit: "모",
        kcal: 295,
        proteinG: 25,
        carbG: 9.8,
        fatG: 17,
      },
      forAmount: null,
    });
    expect(data.ingredients[0]?.source).toContain("곰곰 만능두부");
  });

  it("목살 100 g당 값, 200 g을 물으면 서버가 곱한 값(소수 둘째 자리). 띄어쓰기는 무시한다", async () => {
    const data = await read("목 살", 200);
    expect(data.ingredients[0]).toMatchObject({
      name: "목살",
      perBasis: {
        basisAmount: 100,
        basisUnit: "g",
        kcal: 227,
        proteinG: 17.21,
      },
      forAmount: {
        amount: 200,
        unit: "g",
        kcal: 454,
        proteinG: 34.42,
        carbG: 0,
        fatG: 32.72,
      },
    });
    // 1단위 재료는 분량을 그대로 곱한다 (계란 2개)
    expect((await read("계란", 2)).ingredients[0]?.forAmount).toMatchObject({
      amount: 2,
      unit: "개",
      kcal: 136,
      proteinG: 12.92,
    });
  });

  it("B2-30 13번 경계: 소수 분량(두부 0.5모)은 그대로 곱하고, x.xx5는 소수 둘째 자리에서 올린다(목살 50 g 단백질 17.21 × 0.5 = 8.605 → 8.61)", async () => {
    expect((await read("두부", 0.5)).ingredients[0]?.forAmount).toEqual({
      amount: 0.5,
      unit: "모",
      kcal: 147.5,
      proteinG: 12.5,
      carbG: 4.9,
      fatG: 8.5,
    });
    expect((await read("목살", 50)).ingredients[0]?.forAmount).toEqual({
      amount: 50,
      unit: "g",
      kcal: 113.5,
      proteinG: 8.61,
      carbG: 0,
      fatG: 8.18,
    });
  });

  it("B2-30 13번 경계: 분량 0(과 음수)은 계산하지 않는다. forAmount null이고 기준 분량당 값은 그대로 온다", async () => {
    for (const amount of [0, -100]) {
      const [item] = (await read("목살", amount)).ingredients;
      expect(item?.forAmount).toBeNull();
      expect(item?.perBasis).toMatchObject({
        basisAmount: 100,
        proteinG: 17.21,
      });
    }
  });

  it("분량을 정하지 않는 재료(김치)는 perBasis null·noAmount true, 앱에 없는 재료는 빈 목록", async () => {
    expect((await read("김치", 100)).ingredients).toEqual([
      expect.objectContaining({
        name: "김치",
        unit: null,
        noAmount: true,
        perBasis: null,
        forAmount: null,
      }),
    ]);
    expect(await read("아보카도")).toEqual({
      query: "아보카도",
      ingredients: [],
    });
  });

  it("단위는 있지만 영양 값이 없는 재료는 perBasis null (값 없음, 0이 아니다)", async () => {
    const [row] = await test.db
      .select()
      .from(ingredients)
      .where(eq(ingredients.name, "목살"));
    if (row === undefined) throw new Error("목살");
    onTestFinished(async () => {
      await test.db
        .update(ingredients)
        .set({
          nutritionKcal: row.nutritionKcal,
          nutritionProteinG: row.nutritionProteinG,
          nutritionCarbG: row.nutritionCarbG,
          nutritionFatG: row.nutritionFatG,
          nutritionSource: row.nutritionSource,
        })
        .where(eq(ingredients.id, row.id));
    });
    await test.db
      .update(ingredients)
      .set({
        nutritionKcal: null,
        nutritionProteinG: null,
        nutritionCarbG: null,
        nutritionFatG: null,
        nutritionSource: null,
      })
      .where(eq(ingredients.id, row.id));

    expect((await read("목살", 200)).ingredients[0]).toMatchObject({
      unit: "g",
      noAmount: false,
      perBasis: null,
      source: null,
      forAmount: null,
    });
  });

  it("빠진 항목·모르는 항목은 invalid_input", async () => {
    expect(
      await runAssistantReadTool(
        "read_ingredient_nutrition",
        { ingredientName: "두부" },
        { userId: TEST_OWNER, today: TODAY, db: test.db },
      ),
    ).toEqual({ ok: false, reason: "invalid_input" });
  });
});

type Call = { name: string; input: Record<string, unknown> };

function scriptedModel(...turns: readonly (readonly Call[])[]) {
  let count = 0;
  const askModel: AskAssistantModel = async () => {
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
  return askModel;
}

async function ask(askModel: AskAssistantModel, text: string) {
  const result = await createAssistantProposal(
    { text, viewedWeek: "2026-11-30", selectedDay: null },
    { userId: TEST_OWNER, db: test.db, today: TODAY, askModel },
  );
  if (!result.ok || !("proposal" in result)) {
    throw new Error(result.ok ? "레시피 초안이 왔다" : result.reason);
  }
  return result.proposal;
}

const answer = (text: string): Call => ({
  name: "answer_question",
  input: { text },
});

describe("문장 → 답 (가짜 AI): 읽은 값 그대로면 답 검사를 통과한다", () => {
  it('"두부 영양 알려줘": 1모당 네 값', async () => {
    const text =
      "두부는 1모당 295 kcal, 단백질 25 g, 탄수화물 9.8 g, 지방 17 g이에요.";
    const proposal = await ask(
      scriptedModel(
        [
          {
            name: "read_ingredient_nutrition",
            input: { ingredientName: "두부", amount: null },
          },
        ],
        [answer(text)],
      ),
      "두부 영양 알려줘",
    );
    expect(proposal).toMatchObject({ lines: [], notes: [], answer: text });
  });

  it('"목살 200g 단백질 몇 g?": 서버가 곱한 34.42 g은 통과, AI가 지어낸 34.4 g은 answer_unverified', async () => {
    const read200: Call = {
      name: "read_ingredient_nutrition",
      input: { ingredientName: "목살", amount: 200 },
    };
    const ok = await ask(
      scriptedModel(
        [read200],
        [answer("목살 200 g의 단백질은 34.42 g이에요.")],
      ),
      "목살 200g 단백질 몇 g?",
    );
    expect(ok.answer).toBe("목살 200 g의 단백질은 34.42 g이에요.");

    const made = await ask(
      scriptedModel(
        [{ ...read200, input: { ingredientName: "목살", amount: null } }],
        [answer("목살 200 g의 단백질은 34.4 g이에요.")],
      ),
      "목살 200g 단백질 몇 g?",
    );
    expect(made.answer).toBeNull();
    expect(made.notes).toEqual([
      expect.objectContaining({ reason: "answer_unverified" }),
    ]);
  });
});
