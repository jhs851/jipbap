import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import { RECIPE_STEPS_MAX_LENGTH } from "../domain/recipe-input.ts";
import {
  addRecipe,
  getRecipeEditView,
  getRecipeFormIngredients,
  updateRecipe,
} from "./recipes.ts";
import {
  createSeededDatabase,
  restoreSeededState,
} from "./testing/seeded-database.ts";

// B-5 레시피의 만드는 법(조리 순서·메모). 2,000자, 줄 바꿈을 지킴, 생략은 추가면 없음·수정이면 그대로.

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

async function input(extra: Record<string, unknown> = {}) {
  const chicken = (await getRecipeFormIngredients(TEST_OWNER, test.db)).find(
    (ingredient) => ingredient.name === "닭가슴살",
  );
  return {
    slot: "dinner",
    name: "만드는 법 시험",
    mainProtein: "chicken",
    kcal: 700,
    proteinG: 60,
    ingredients: [{ kind: "existing", ingredientId: chicken?.id, amount: 200 }],
    ...extra,
  };
}

async function stepsOf(recipeId: number) {
  return (await getRecipeEditView(TEST_OWNER, recipeId, test.db))?.recipe.steps;
}

async function added(extra: Record<string, unknown> = {}) {
  const result = await addRecipe(TEST_OWNER, await input(extra), test.db);
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.recipeId;
}

describe("만드는 법 저장과 읽기 (B-5)", () => {
  it("앞뒤 공백만 떼고 안의 줄 바꿈은 지켜 저장한다. 수정용 읽기에 온다", async () => {
    const id = await added({
      steps:
        "  1. 닭가슴살에 소금을 뿌린다.\n2. 팬에 4분씩 굽는다.\n\n메모: 약불  ",
    });
    expect(await stepsOf(id)).toBe(
      "1. 닭가슴살에 소금을 뿌린다.\n2. 팬에 4분씩 굽는다.\n\n메모: 약불",
    );
  });

  it("추가에서 생략·null·빈 글자·공백뿐이면 없음(null)이다", async () => {
    for (const extra of [
      {},
      { steps: null },
      { steps: "" },
      { steps: " \n " },
    ]) {
      expect(await stepsOf(await added(extra))).toBeNull();
    }
  });

  it("수정에서 생략하면 지금 값 그대로(웹 폼은 보내지 않는다), 비우면 지운다, 보내면 바뀐다", async () => {
    const id = await added({ steps: "처음 순서" });
    expect(
      await updateRecipe(
        TEST_OWNER,
        { recipeId: id, ...(await input()) },
        test.db,
      ),
    ).toEqual({ ok: true, recipeId: id, warnings: expect.any(Array) });
    expect(await stepsOf(id)).toBe("처음 순서");

    await updateRecipe(
      TEST_OWNER,
      { recipeId: id, ...(await input({ steps: "바꾼 순서" })) },
      test.db,
    );
    expect(await stepsOf(id)).toBe("바꾼 순서");

    await updateRecipe(
      TEST_OWNER,
      { recipeId: id, ...(await input({ steps: "" })) },
      test.db,
    );
    expect(await stepsOf(id)).toBeNull();
  });

  it(`경계: ${RECIPE_STEPS_MAX_LENGTH}자(이모지 하나가 1자)는 저장되고 1자 넘으면 too_long, 글자가 아니면 not_text. 거절이면 아무것도 저장하지 않는다`, async () => {
    const atLimit = `${"가".repeat(RECIPE_STEPS_MAX_LENGTH - 1)}🍳`;
    expect(await stepsOf(await added({ steps: atLimit }))).toBe(atLimit);

    for (const [steps, code] of [
      ["가".repeat(RECIPE_STEPS_MAX_LENGTH + 1), "too_long"],
      [123, "not_text"],
    ] as const) {
      expect(
        await addRecipe(
          TEST_OWNER,
          await input({ name: "거절 시험", steps }),
          test.db,
        ),
      ).toEqual({
        ok: false,
        reason: "invalid_input",
        errors: [],
        lineErrors: [],
        carbFatErrors: [],
        lineNutritionErrors: [],
        stepsErrors: [{ field: "steps", code }],
        mealsErrors: [],
      });
    }
    const [row] = (
      await test.db.execute(
        sql`select count(*)::int as n from recipes where name = '거절 시험'`,
      )
    ).rows as { n: number }[];
    expect(row?.n).toBe(0);
  });

  it("수정에서 너무 긴 만드는 법은 too_long이고 지금 값이 그대로다", async () => {
    const id = await added({ steps: "처음 순서" });
    expect(
      await updateRecipe(
        TEST_OWNER,
        {
          recipeId: id,
          ...(await input({ steps: "가".repeat(RECIPE_STEPS_MAX_LENGTH + 1) })),
        },
        test.db,
      ),
    ).toMatchObject({
      ok: false,
      reason: "invalid_input",
      stepsErrors: [{ field: "steps", code: "too_long" }],
      mealsErrors: [],
    });
    expect(await stepsOf(id)).toBe("처음 순서");
  });

  it("DB 검사도 2,000자를 넘는 값과 빈 글자를 막는다 (recipes_steps_length_check)", async () => {
    const id = await added();
    for (const value of ["", "가".repeat(RECIPE_STEPS_MAX_LENGTH + 1)]) {
      await expect(
        test.db.execute(
          sql`update recipes set steps = ${value} where id = ${id}`,
        ),
      ).rejects.toThrow();
    }
  });
});
