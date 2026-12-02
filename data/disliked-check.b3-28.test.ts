import { and, eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  aiUsage,
  authUsers,
  consentRecords,
  ingredients,
  recipeIngredients,
  recipes,
  settings,
} from "../db/schema.ts";
import { seedUserDefaults } from "../db/seed/seed-database.ts";
import { SEED_DISLIKED_INGREDIENTS } from "../db/seed/settings.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { insertApprovedUser, TEST_OWNER } from "../db/testing/test-owner.ts";
import type { UserId } from "../domain/account.ts";
import { AI_CONSENT_VERSION } from "../domain/ai-consent.ts";
import type { AskDislikedCheckModel } from "./ai/disliked-check.ts";
import { agreeToAiConsent, withdrawAiConsent } from "./ai-consent.ts";
import { recordAiUsage } from "./ai-usage.ts";
import { checkRecipeDislikes } from "./disliked-check.ts";
import { createSeededDatabase } from "./testing/seeded-database.ts";

// B3-28 손으로 만든 레시피의 싫어하는 재료 검사. 실제 AI는 부르지 않고 가짜 판정기를 끼운다 (실제 호출 확인은 QA3-02 때, 리더십).
// X(TEST_OWNER)는 AI 켜짐·동의·심바 문장, Y는 AI 켜짐·동의·빈 문장.

const Y = "user-y" as UserId;

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
  await insertApprovedUser(test.db, Y);
  await seedUserDefaults(test.db, Y);
});

beforeEach(async () => {
  await test.db.delete(consentRecords);
  await test.db
    .update(authUsers)
    .set({ aiEnabled: true })
    .where(eq(authUsers.id, TEST_OWNER));
  await test.db
    .update(authUsers)
    .set({ aiEnabled: true })
    .where(eq(authUsers.id, Y));
  await test.db
    .update(settings)
    .set({ dislikedIngredients: SEED_DISLIKED_INGREDIENTS })
    .where(eq(settings.userId, TEST_OWNER));
  await test.db
    .update(settings)
    .set({ dislikedIngredients: "" })
    .where(eq(settings.userId, Y));
  await agreeToAiConsent(TEST_OWNER, AI_CONSENT_VERSION, test.db);
  await agreeToAiConsent(Y, AI_CONSENT_VERSION, test.db);
});

afterAll(async () => {
  await test.close();
});

async function ingredientId(name: string, owner: UserId = TEST_OWNER) {
  const [row] = await test.db
    .select({ id: ingredients.id })
    .from(ingredients)
    .where(and(eq(ingredients.userId, owner), eq(ingredients.name, name)));
  if (row === undefined) throw new Error(`재료가 없다: ${name}`);
  return row.id;
}

async function existing(name: string, amount: number | null = 1) {
  return { kind: "existing", ingredientId: await ingredientId(name), amount };
}

const NEW_PAPRIKA = {
  kind: "new",
  name: "파프리카",
  category: "veg_seasoning",
  unit: "g",
  coupangQuery: null,
  amount: 50,
};

/** 가짜 판정기: 문장에 "파프리카"를 싫다고 본다고 가정하고, 받은 재료 가운데 파프리카만 돌려준다. */
function fakeModel() {
  return vi.fn<AskDislikedCheckModel>(async ({ prompt }) => ({
    dislikedIngredients: prompt.includes("- 파프리카") ? ["파프리카"] : [],
  }));
}

describe("B3-28 1·2번: AI 켜짐·동의를 마친 X", () => {
  it('"등심, 양파, 파프리카"는 파프리카가 걸린다. 문장과 재료 이름이 판정기에 간다', async () => {
    const askModel = fakeModel();
    const result = await checkRecipeDislikes(
      TEST_OWNER,
      {
        ingredients: [
          await existing("등심", 200),
          await existing("양파"),
          NEW_PAPRIKA,
        ],
      },
      { askModel },
      test.db,
    );
    expect(result).toEqual({
      ok: true,
      status: "found",
      ingredients: ["파프리카"],
      skipped: null,
    });
    const prompt = askModel.mock.calls[0]?.[0].prompt ?? "";
    expect(prompt).toContain(SEED_DISLIKED_INGREDIENTS);
    expect(prompt).toContain("- 등심");
    expect(prompt).toContain("- 양파");
  });

  it('"등심, 김치, 양파, 마늘, 숙주"는 걸리지 않는다 (clean)', async () => {
    const result = await checkRecipeDislikes(
      TEST_OWNER,
      {
        ingredients: await Promise.all(
          ["등심", "김치", "양파", "마늘", "숙주"].map((name) =>
            existing(name, name === "김치" ? null : 1),
          ),
        ),
      },
      { askModel: fakeModel() },
      test.db,
    );
    expect(result).toEqual({
      ok: true,
      status: "clean",
      ingredients: [],
      skipped: null,
    });
  });

  it("판정기가 재료 목록에 없는 이름을 돌려주면 버리고, 걸린 재료는 가나다순이다", async () => {
    const askModel = vi.fn<AskDislikedCheckModel>(async () => ({
      dislikedIngredients: ["피망", "파프리카", "숙주", "파프리카"],
    }));
    const result = await checkRecipeDislikes(
      TEST_OWNER,
      { ingredients: [NEW_PAPRIKA, await existing("숙주")] },
      { askModel },
      test.db,
    );
    expect(result).toMatchObject({
      status: "found",
      ingredients: ["숙주", "파프리카"],
    });
  });
});

describe("B3-28 3번: AI를 부르지 않는 경우 (검사 안 함)", () => {
  it.each([
    [
      "AI 꺼짐",
      async () => {
        await test.db
          .update(authUsers)
          .set({ aiEnabled: false })
          .where(eq(authUsers.id, TEST_OWNER));
      },
      "ai_disabled",
    ],
    [
      "동의 전",
      async () => {
        await test.db
          .delete(consentRecords)
          .where(eq(consentRecords.userId, TEST_OWNER));
      },
      "ai_consent_required",
    ],
    [
      "동의 거둠",
      async () => {
        await withdrawAiConsent(TEST_OWNER, test.db);
      },
      "ai_consent_required",
    ],
    [
      "싫어하는 재료 문장이 비어 있음",
      async () => {
        await test.db
          .update(settings)
          .set({ dislikedIngredients: "  " })
          .where(eq(settings.userId, TEST_OWNER));
      },
      "no_disliked_text",
    ],
  ] as const)(
    "%s: AI 서비스가 불리지 않고 not_checked(%s)",
    async (_label, arrange, skipped) => {
      await arrange();
      const askModel = fakeModel();
      expect(
        await checkRecipeDislikes(
          TEST_OWNER,
          { ingredients: [NEW_PAPRIKA] },
          { askModel },
          test.db,
        ),
      ).toEqual({ ok: true, status: "not_checked", ingredients: [], skipped });
      expect(askModel).not.toHaveBeenCalled();
    },
  );
});

describe("B3-28 4번: 판정 실패는 failed (저장은 앱이 그대로 한다)", () => {
  it.each([
    ["AI 오류(예외)", "overloaded"],
    ["시간 초과(예외)", "timeout"],
    ["거절·이상한 응답(null)", null],
  ] as const)("%s", async (_label, failure) => {
    const askModel = vi.fn<AskDislikedCheckModel>(async () => {
      if (failure === null) return null;
      throw new Error(failure);
    });
    expect(
      await checkRecipeDislikes(
        TEST_OWNER,
        { ingredients: [NEW_PAPRIKA] },
        { askModel },
        test.db,
      ),
    ).toEqual({ ok: true, status: "failed", ingredients: [], skipped: null });
  });

  it("서버에 AI 키가 없으면(판정기 없음) failed", async () => {
    expect(
      await checkRecipeDislikes(
        TEST_OWNER,
        { ingredients: [NEW_PAPRIKA] },
        {},
        test.db,
      ),
    ).toMatchObject({ status: "failed" });
  });
});

describe("B3-28 5번: 수정에서 재료 줄이 그대로면 AI를 부르지 않는다", () => {
  async function stewLines() {
    const [stew] = await test.db
      .select({ id: recipes.id })
      .from(recipes)
      .where(
        and(
          eq(recipes.userId, TEST_OWNER),
          eq(recipes.name, "두부 김치찌개 + 밥"),
        ),
      );
    if (stew === undefined) throw new Error("레시피가 없다");
    const lines = await test.db
      .select({
        ingredientId: recipeIngredients.ingredientId,
        amount: recipeIngredients.amount,
      })
      .from(recipeIngredients)
      .where(eq(recipeIngredients.recipeId, stew.id));
    return { recipeId: stew.id, lines };
  }

  it("재료 종류가 같으면(분량만 바꿈) ingredients_unchanged, 재료를 더하면 검사한다", async () => {
    const { recipeId, lines } = await stewLines();
    const askModel = fakeModel();
    const same = await checkRecipeDislikes(
      TEST_OWNER,
      {
        recipeId,
        ingredients: lines.map((line) => ({
          kind: "existing",
          ingredientId: line.ingredientId,
          amount: line.amount === null ? null : line.amount * 2,
        })),
      },
      { askModel },
      test.db,
    );
    expect(same).toEqual({
      ok: true,
      status: "not_checked",
      ingredients: [],
      skipped: "ingredients_unchanged",
    });
    expect(askModel).not.toHaveBeenCalled();

    const added = await checkRecipeDislikes(
      TEST_OWNER,
      {
        recipeId,
        ingredients: [
          ...lines.map((line) => ({
            kind: "existing",
            ingredientId: line.ingredientId,
            amount: line.amount,
          })),
          NEW_PAPRIKA,
        ],
      },
      { askModel },
      test.db,
    );
    expect(added).toMatchObject({ status: "found" });
    expect(askModel).toHaveBeenCalledTimes(1);
  });
});

describe("B3-28 6번: 검사 호출은 그 사람의 AI 사용량에 들어간다", () => {
  it("사용량 종류 disliked_check로 기록된다 (실제 호출 askClaudeDislikedCheckFor가 남기는 값)", async () => {
    await recordAiUsage(
      {
        userId: TEST_OWNER,
        kind: "disliked_check",
        model: "claude-sonnet-5-5",
        usage: { input_tokens: 300, output_tokens: 20 },
      },
      test.db,
    );
    const rows = await test.db
      .select({ kind: aiUsage.kind })
      .from(aiUsage)
      .where(eq(aiUsage.userId, TEST_OWNER));
    expect(rows.map((row) => row.kind)).toContain("disliked_check");
  });
});

describe("B3-28 7번: 다른 사용자", () => {
  it("Y의 세션은 Y의 문장(빈 칸)으로 보므로 X의 문장으로 검사되지 않는다. X의 레시피 번호는 not_found", async () => {
    const askModel = fakeModel();
    expect(
      await checkRecipeDislikes(
        Y,
        { ingredients: [NEW_PAPRIKA] },
        { askModel },
        test.db,
      ),
    ).toMatchObject({ status: "not_checked", skipped: "no_disliked_text" });
    expect(askModel).not.toHaveBeenCalled();
    await test.db
      .update(settings)
      .set({ dislikedIngredients: "파프리카" })
      .where(eq(settings.userId, Y));
    const [xRecipe] = await test.db
      .select({ id: recipes.id })
      .from(recipes)
      .where(eq(recipes.userId, TEST_OWNER))
      .limit(1);
    expect(
      await checkRecipeDislikes(
        Y,
        { recipeId: xRecipe?.id, ingredients: [NEW_PAPRIKA] },
        { askModel },
        test.db,
      ),
    ).toEqual({ ok: false, reason: "not_found" });
    // X의 재료 번호는 Y에게 없는 재료라 이름으로 바뀌지 않는다
    const xOnion = await ingredientId("양파");
    expect(
      await checkRecipeDislikes(
        Y,
        {
          ingredients: [{ kind: "existing", ingredientId: xOnion, amount: 1 }],
        },
        { askModel },
        test.db,
      ),
    ).toMatchObject({ status: "not_checked", skipped: "no_ingredients" });
  });
});

describe("입력 모양", () => {
  it("본문이 객체가 아니거나 재료 줄이 배열이 아니면 invalid_input", async () => {
    for (const input of [null, {}, { ingredients: "등심" }]) {
      expect(await checkRecipeDislikes(TEST_OWNER, input, {}, test.db)).toEqual(
        { ok: false, reason: "invalid_input" },
      );
    }
  });
});
