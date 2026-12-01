import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recipeIdempotencyKeys, recipes } from "../db/schema.ts";
import type { TestDatabase } from "../db/testing/test-database.ts";
import { TEST_OWNER } from "../db/testing/test-owner.ts";
import { addRecipe, getRecipeFormIngredients } from "./recipes.ts";
import { createSeededDatabase } from "./testing/seeded-database.ts";

// 레시피 추가의 Idempotency-Key 만료 (24시간, api-v2 5.3).

let test: TestDatabase;

beforeAll(async () => {
  test = await createSeededDatabase();
});
beforeEach(async () => {
  await test.db.delete(recipeIdempotencyKeys);
});
afterAll(async () => {
  await test.close();
});

async function input(name: string) {
  const chicken = (await getRecipeFormIngredients(TEST_OWNER, test.db)).find(
    (ingredient) => ingredient.name === "닭가슴살",
  );
  return {
    slot: "dinner",
    name,
    mainProtein: "chicken",
    kcal: 700,
    proteinG: 60,
    ingredients: [{ kind: "existing", ingredientId: chicken?.id, amount: 200 }],
  };
}

async function count(name: string) {
  const rows = await test.db
    .select({ id: recipes.id })
    .from(recipes)
    .where(sql`${recipes.name} = ${name}`);
  return rows.length;
}

describe("Idempotency-Key 만료", () => {
  it("24시간이 지난 키는 잊는다: 같은 키로 보내면 새로 만든다. 24시간 안이면 처음 결과다", async () => {
    const key = "expiry-test-key-0001";
    const first = await addRecipe(
      TEST_OWNER,
      await input("만료 시험 A"),
      test.db,
      {
        idempotencyKey: key,
      },
    );
    await test.db.execute(
      sql`update recipe_idempotency_keys set created_at = now() - interval '23 hours 59 minutes'`,
    );
    expect(
      await addRecipe(TEST_OWNER, await input("만료 시험 A"), test.db, {
        idempotencyKey: key,
      }),
    ).toEqual(first);
    expect(await count("만료 시험 A")).toBe(1);

    await test.db.execute(
      sql`update recipe_idempotency_keys set created_at = now() - interval '24 hours 1 minute'`,
    );
    const later = await addRecipe(
      TEST_OWNER,
      await input("만료 시험 A"),
      test.db,
      {
        idempotencyKey: key,
      },
    );
    expect(later.ok).toBe(true);
    expect(later).not.toEqual(first);
    expect(await count("만료 시험 A")).toBe(2);
    // 지난 키 줄은 지워지고 새 줄 하나만 남는다
    expect(await test.db.select().from(recipeIdempotencyKeys)).toHaveLength(1);
  });

  it("웹 폼(키 없이 부르는 addRecipe)은 키 표를 쓰지 않는다", async () => {
    await addRecipe(TEST_OWNER, await input("웹 폼 시험"), test.db);
    expect(await test.db.select().from(recipeIdempotencyKeys)).toEqual([]);
  });
});
