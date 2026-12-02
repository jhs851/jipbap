import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ingredients, recipes } from "../../db/schema.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";
import { TEST_OWNER } from "../../db/testing/test-owner.ts";
import type { RecipeDraftModelOutput } from "../../domain/recipe-draft.ts";
import {
  type AskRecipeDraftModel,
  RECIPE_DRAFT_SYSTEM,
} from "../ai/recipe-draft-model.ts";
import { addRecipe, getRecipeFormIngredients } from "../recipes.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "../testing/seeded-database.ts";
import { createRecipeDraft } from "./recipe-draft.ts";

// B3-31 AI 레시피 초안의 ml 옮기기 (v3 C-6, decisions 291행). AI는 가짜 응답으로 바꿔 끼운다.
// 실제 Claude 호출 확인(2번)은 이 묶음에서 하지 않았다 (리더십 지시: 실제 AI 호출 금지). docs/api-v3.md 6.7.

const SOURCE = "간장 2큰술, 맛술 1큰술, 물 1컵, 고춧가루 1큰술, 설탕 1작은술";

/** 291행 규칙대로 옮긴 초안: 액체는 ml(1큰술 15, 1작은술 5, 1컵 200), 가루는 g 추정. 만드는 법은 원문 그대로. */
const BRAISED: RecipeDraftModelOutput = {
  isRecipe: true,
  slot: "dinner",
  name: "돼지고기 간장조림 + 밥",
  mainProtein: "pork",
  servings: 1,
  ingredients: [
    {
      name: "목살",
      amount: 200,
      unit: "g",
      category: "protein",
      coupangQuery: "목살",
      nutrition: null,
    },
    {
      name: "간장",
      amount: 30,
      unit: "ml",
      category: "veg_seasoning",
      coupangQuery: "양조간장",
      nutrition: { kcal: 57, proteinG: 8.8, carbG: 7.4, fatG: 0 },
    },
    {
      name: "맛술",
      amount: 15,
      unit: "ml",
      category: "veg_seasoning",
      coupangQuery: "맛술",
      nutrition: { kcal: 230, proteinG: 0.3, carbG: 42, fatG: 0 },
    },
    {
      name: "물",
      amount: 200,
      unit: "ml",
      category: "veg_seasoning",
      coupangQuery: "생수",
      nutrition: { kcal: 0, proteinG: 0, carbG: 0, fatG: 0 },
    },
    {
      name: "고춧가루",
      amount: 7,
      unit: "g",
      category: "veg_seasoning",
      coupangQuery: "고춧가루",
      nutrition: { kcal: 330, proteinG: 13, carbG: 56, fatG: 9 },
    },
    {
      name: "설탕",
      amount: 4,
      unit: "g",
      category: "veg_seasoning",
      coupangQuery: "설탕",
      nutrition: { kcal: 387, proteinG: 0, carbG: 100, fatG: 0 },
    },
  ],
  excludedIngredients: [],
  steps: `1. ${SOURCE}을 섞어 양념을 만든다.\n2. 목살에 양념을 붓고 졸인다.`,
  otherRequests: false,
};

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});

beforeEach(async () => {
  await restoreSeededState(test);
  // 2번 테스트가 저장한 레시피를 지운 뒤 그 재료를 지운다
  await test.db
    .delete(recipes)
    .where(
      and(
        eq(recipes.userId, TEST_OWNER),
        eq(recipes.name, "돼지고기 간장조림 + 밥"),
      ),
    );
  for (const name of ["간장", "맛술", "물", "고춧가루", "설탕"]) {
    await test.db
      .delete(ingredients)
      .where(
        and(eq(ingredients.userId, TEST_OWNER), eq(ingredients.name, name)),
      );
  }
});

afterAll(async () => {
  await test.close();
});

async function draftOf(output: RecipeDraftModelOutput) {
  const prompts: { system: string; prompt: string }[] = [];
  const askModel: AskRecipeDraftModel = async (request) => {
    prompts.push(request);
    return structuredClone(output);
  };
  const result = await createRecipeDraft(
    { kind: "text", text: `${SOURCE}\n1. 섞는다 2. 졸인다` },
    { userId: TEST_OWNER, db: test.db, askModel },
  );
  if (!result.ok) throw new Error(result.reason);
  return { draft: result.draft, prompts };
}

describe("B3-31 1번: 새 재료의 액체는 ml, 가루는 g", () => {
  it("지시문이 숟가락·컵을 ml로 옮기는 규칙과 100 ml당 영양을 AI에게 알린다", async () => {
    const { prompts } = await draftOf(BRAISED);

    expect(prompts[0]?.system).toBe(RECIPE_DRAFT_SYSTEM);
    expect(RECIPE_DRAFT_SYSTEM).toContain("1큰술 = 15 ml");
    expect(RECIPE_DRAFT_SYSTEM).toContain("1작은술 = 5 ml");
    expect(RECIPE_DRAFT_SYSTEM).toContain("1컵 = 200 ml");
    expect(RECIPE_DRAFT_SYSTEM).toContain("ml이면 100 ml당");
  });

  it("간장 30 ml, 맛술 15 ml, 물 200 ml는 ml 새 재료 줄이고, 고춧가루·설탕은 g다. 그대로 저장하면 ml 재료가 생기고 영양 기준은 100 ml다", async () => {
    const { draft } = await draftOf(BRAISED);
    const newLines = draft.input.ingredients.flatMap((line) =>
      line.kind === "new" ? [[line.name, line.amount, line.unit]] : [],
    );
    expect(newLines).toEqual([
      ["간장", 30, "ml"],
      ["맛술", 15, "ml"],
      ["물", 200, "ml"],
      ["고춧가루", 7, "g"],
      ["설탕", 4, "g"],
    ]);

    expect(await addRecipe(TEST_OWNER, draft.input, test.db)).toMatchObject({
      ok: true,
    });
    const soy = (await getRecipeFormIngredients(TEST_OWNER, test.db)).find(
      (item) => item.name === "간장",
    );
    expect(soy).toMatchObject({
      unit: "ml",
      nutrition: { kcal: 57, basis: { amount: 100, unit: "ml" } },
      nutritionSource: "AI 추정",
    });
  });
});

describe("B3-31 3번: 기존 재료 간장이 아직 g인데 AI가 ml로 줌", () => {
  it("그 줄의 분량을 비우고 unitMismatchIngredients로 알린다 (서버 오류가 아니다)", async () => {
    await test.db.insert(ingredients).values({
      userId: TEST_OWNER,
      name: "간장",
      category: "veg_seasoning",
      unit: "g",
      isStaple: false,
      coupangQuery: "간장",
    });
    const [soy] = await test.db
      .select({ id: ingredients.id })
      .from(ingredients)
      .where(
        and(eq(ingredients.userId, TEST_OWNER), eq(ingredients.name, "간장")),
      );

    const { draft } = await draftOf(BRAISED);

    expect(draft.notes.unitMismatchIngredients).toEqual(["간장"]);
    expect(
      draft.input.ingredients.find(
        (line) => line.kind === "existing" && line.ingredientId === soy?.id,
      ),
    ).toEqual({ kind: "existing", ingredientId: soy?.id, amount: null });
  });
});

describe("B3-31 4번: 만드는 법은 원문 그대로", () => {
  it('"간장 2큰술"이 만드는 법에 그대로 남는다', async () => {
    const { draft } = await draftOf(BRAISED);
    expect(draft.input.steps).toContain("간장 2큰술");
    expect(draft.input.steps).not.toContain("30 ml");
  });
});
