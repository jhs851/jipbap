import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ingredients } from "../../db/schema.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import { TEST_OWNER } from "../../db/testing/test-owner.ts";
import type { RecipeDraftModelOutput } from "../../domain/recipe-draft.ts";
import type { AskRecipeDraftModel } from "../ai/recipe-draft-model.ts";
import { addRecipe, estimateRecipeFormNutrition } from "../recipes.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../testing/seeded-database.ts";
import { createRecipeDraft } from "./recipe-draft.ts";

// B3-73 분량 빈 재료(분량 빔)와 분량 없는 재료(분량 없음)를 가르는 값 (묶음 바, decisions 440행, design-v3 58.7-7 "be 요청").
// AI는 가짜 응답으로 바꿔 끼운다 (실제 AI 호출 없음). 모양은 docs/api-v3.md 17장.

type Line = RecipeDraftModelOutput["ingredients"][number];

function line(name: string, amount: number | null, unit: Line["unit"]): Line {
  return {
    name,
    amount,
    unit,
    category: "protein",
    coupangQuery: name,
    nutrition: null,
  };
}

function draftOutput(lines: Line[]): RecipeDraftModelOutput {
  return {
    isRecipe: true,
    slot: "dinner",
    name: "닭갈비 + 밥",
    mainProtein: "chicken",
    servings: 1,
    ingredients: lines,
    excludedIngredients: [],
    steps: null,
    otherRequests: false,
  };
}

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

async function draftOf(output: RecipeDraftModelOutput) {
  const askModel: AskRecipeDraftModel = async () => structuredClone(output);
  const result = await createRecipeDraft(
    { kind: "menu", text: "닭갈비" },
    { userId: TEST_OWNER, db: test.db, askModel },
  );
  if (!result.ok) throw new Error(result.reason);
  return result.draft;
}

async function insertSoy(unit: "ml" | "g"): Promise<number> {
  await test.db
    .insert(ingredients)
    .values({
      userId: TEST_OWNER,
      name: "진간장",
      category: "veg_seasoning",
      unit,
      isStaple: false,
      coupangQuery: "진간장",
      nutritionKcal: 57,
      nutritionProteinG: 8.8,
      nutritionCarbG: 7.4,
      nutritionFatG: 0,
    })
    // 재료는 restoreSeededState가 지우지 않는다: 앞 테스트가 넣은 진간장이면 단위만 바꾼다
    .onConflictDoUpdate({
      target: [ingredients.userId, ingredients.name],
      set: { unit },
    });
  return idOf("진간장");
}

async function idOf(name: string): Promise<number> {
  const [row] = await test.db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(and(eq(ingredients.userId, TEST_OWNER), eq(ingredients.name, name)));
  if (row === undefined) throw new Error(`${name} 없음`);
  return row.id;
}

describe("B3-73 1번: 초안 notes가 분량 빔과 분량 없음을 가른다", () => {
  it("닭가슴살(g) 분량 빔·고추장(단위 없음)·양파(분량 있음): blankAmountIngredients는 닭가슴살뿐, noAmountIngredients는 지금처럼 둘 다", async () => {
    const draft = await draftOf(
      draftOutput([
        line("닭가슴살", null, null),
        line("고추장", null, null),
        line("양파", 0.5, "개"),
      ]),
    );
    expect(draft.notes.blankAmountIngredients).toEqual(["닭가슴살"]);
    expect([...draft.notes.noAmountIngredients].sort()).toEqual(
      ["고추장", "닭가슴살"].sort(),
    );
    for (const name of draft.notes.blankAmountIngredients ?? []) {
      expect(draft.notes.noAmountIngredients).toContain(name);
    }
  });
});

describe("B3-73 2번: 단위가 달라 서버가 비운 줄도 분량 빔이다", () => {
  it("진간장이 g인데 AI가 ml로 줌: unitMismatchIngredients와 blankAmountIngredients 둘 다에 진간장", async () => {
    const soyId = await insertSoy("g");
    const draft = await draftOf(
      draftOutput([line("닭가슴살", 150, "g"), line("진간장", 30, "ml")]),
    );
    expect(draft.notes.unitMismatchIngredients).toEqual(["진간장"]);
    expect(draft.notes.blankAmountIngredients).toEqual(["진간장"]);
    expect(draft.notes.noAmountIngredients).toEqual(["진간장"]);
    expect(
      draft.input.ingredients.find(
        (item) => item.kind === "existing" && item.ingredientId === soyId,
      ),
    ).toEqual({ kind: "existing", ingredientId: soyId, amount: null });
  });
});

describe("B3-73 3번 (가): 단위 있는 새 재료가 분량 없이 오면 분량 빔으로 받는다", () => {
  const OUTPUT = draftOutput([
    line("닭가슴살", 150, "g"),
    {
      name: "올리고당",
      amount: null,
      unit: "ml",
      category: "veg_seasoning",
      coupangQuery: "올리고당",
      nutrition: { kcal: 300, proteinG: 0, carbG: 75, fatG: 0 },
    },
    {
      name: "후추",
      amount: null,
      unit: null,
      category: "veg_seasoning",
      coupangQuery: "후추",
      nutrition: null,
    },
  ]);

  it("초안: 올리고당(ml, 분량 null)은 blankAmountIngredients에, 단위 없는 새 양념 후추는 noAmountIngredients에만", async () => {
    const draft = await draftOf(OUTPUT);
    expect(draft.notes.blankAmountIngredients).toEqual(["올리고당"]);
    expect(draft.notes.noAmountIngredients).toEqual(["올리고당", "후추"]);
    expect(draft.notes.newIngredientNames).toEqual(["올리고당", "후추"]);
  });

  /** 앱이 보내는 모양: 단위 없는 새 재료는 "none"(design-v3 40.3), 올리고당 줄에는 patch를 붙인다. */
  function sentLines(
    draft: Awaited<ReturnType<typeof draftOf>>,
    patch: Record<string, unknown>,
  ) {
    return draft.input.ingredients.map((item) => {
      if (item.kind !== "new") return item;
      const sent = { ...item, unit: item.unit ?? "none" };
      return item.name === "올리고당" ? { ...sent, ...patch } : sent;
    });
  }

  it("재료로 계산: 그 새 재료 줄을 amountBlank: true로 비운 채 보내면 오류 없이 계산에서 빠지고, 표시가 없으면 전처럼 required(v2 15.4 재료 거절)다", async () => {
    const draft = await draftOf(OUTPUT);
    const withMark = await estimateRecipeFormNutrition(
      TEST_OWNER,
      { ingredients: sentLines(draft, { amountBlank: true }) },
      test.db,
    );
    expect(withMark).toMatchObject({
      ok: true,
      estimate: {
        blankAmountIngredients: ["올리고당"],
        noAmountIngredients: ["올리고당", "후추"],
      },
    });

    const withoutMark = await estimateRecipeFormNutrition(
      TEST_OWNER,
      { ingredients: sentLines(draft, {}) },
      test.db,
    );
    expect(withoutMark).toMatchObject({
      ok: false,
      lineErrors: [{ line: 1, field: "amount", code: "required" }],
    });
  });

  it("amountBlank: true여도 분량을 채우면 그 값으로 계산하고, 레시피 저장은 amountBlank를 보지 않아 비운 채면 required다", async () => {
    const draft = await draftOf(OUTPUT);
    const filled = await estimateRecipeFormNutrition(
      TEST_OWNER,
      { ingredients: sentLines(draft, { amountBlank: true, amount: 15 }) },
      test.db,
    );
    expect(filled).toMatchObject({
      ok: true,
      estimate: { blankAmountIngredients: [], noAmountIngredients: ["후추"] },
    });

    expect(
      await addRecipe(
        TEST_OWNER,
        {
          ...draft.input,
          ingredients: sentLines(draft, { amountBlank: true }),
        },
        test.db,
      ),
    ).toMatchObject({
      ok: false,
      lineErrors: expect.arrayContaining([
        expect.objectContaining({ line: 1, field: "amount", code: "required" }),
      ]),
    });
  });
});

describe("B3-73 4번: 재료로 계산 응답도 가른다", () => {
  it("진간장(ml)을 amountBlank: true로 비우고 고추장(단위 없음): blankAmountIngredients는 진간장, noAmountIngredients는 진간장·고추장, 계산 값은 표시 없이 진간장 줄을 뺀 것과 같다", async () => {
    const soyId = await insertSoy("ml");
    const chickenId = await idOf("닭가슴살");
    const gochujangId = await idOf("고추장");
    const result = await estimateRecipeFormNutrition(
      TEST_OWNER,
      {
        ingredients: [
          { kind: "existing", ingredientId: chickenId, amount: 150 },
          {
            kind: "existing",
            ingredientId: soyId,
            amount: null,
            amountBlank: true,
          },
          { kind: "existing", ingredientId: gochujangId, amount: null },
        ],
      },
      test.db,
    );
    expect(result).toMatchObject({
      ok: true,
      estimate: {
        blankAmountIngredients: ["진간장"],
        noAmountIngredients: ["진간장", "고추장"],
      },
    });

    const withoutSoy = await estimateRecipeFormNutrition(
      TEST_OWNER,
      {
        ingredients: [
          { kind: "existing", ingredientId: chickenId, amount: 150 },
          { kind: "existing", ingredientId: gochujangId, amount: null },
        ],
      },
      test.db,
    );
    if (!result.ok || !withoutSoy.ok) throw new Error("계산 실패");
    expect({
      kcal: result.estimate.kcal,
      proteinG: result.estimate.proteinG,
      carbG: result.estimate.carbG,
      fatG: result.estimate.fatG,
      perMeal: result.estimate.perMeal,
    }).toEqual({
      kcal: withoutSoy.estimate.kcal,
      proteinG: withoutSoy.estimate.proteinG,
      carbG: withoutSoy.estimate.carbG,
      fatG: withoutSoy.estimate.fatG,
      perMeal: withoutSoy.estimate.perMeal,
    });
    // 닭가슴살 150 g (106 kcal/100 g) = 159
    expect(result.estimate.kcal).toBe(159);
  });
});

describe("B3-73 5·6번: 분량 빈 줄이 없으면 빈 목록이고, 다른 칸은 그대로다", () => {
  it("초안: 분량 빈 줄 없음 → blankAmountIngredients는 칸을 빼지 않고 []. 다른 notes 칸은 지금 그대로(새 칸 하나만 더함)", async () => {
    const draft = await draftOf(
      draftOutput([line("닭가슴살", 150, "g"), line("고추장", null, null)]),
    );
    expect(draft.notes.blankAmountIngredients).toEqual([]);
    expect(draft.notes.noAmountIngredients).toEqual(["고추장"]);
  });

  it("재료로 계산: 분량 빈 줄 없음 → []", async () => {
    const chickenId = await idOf("닭가슴살");
    const result = await estimateRecipeFormNutrition(
      TEST_OWNER,
      {
        ingredients: [
          { kind: "existing", ingredientId: chickenId, amount: 150 },
        ],
      },
      test.db,
    );
    expect(result).toMatchObject({
      ok: true,
      estimate: { blankAmountIngredients: [], noAmountIngredients: [] },
    });
  });
});
