import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { asc, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MIGRATIONS_FOLDER } from "./migrations-folder.ts";
import { ingredients, recipes } from "./schema.ts";
import { SEED_INGREDIENT_NUTRITION } from "./seed/ingredient-nutrition.ts";
import { SEED_INGREDIENTS } from "./seed/ingredients.ts";
import { roundCarbFat, SEED_RECIPE_CARB_FAT } from "./seed/recipe-carb-fat.ts";
import { SEED_RECIPES } from "./seed/recipes.ts";
import {
  createTestDatabase,
  type TestDatabase,
} from "./testing/test-database.ts";
import { seedTestOwner, TEST_OWNER } from "./testing/test-owner.ts";

// B2-28 1·3번: 재료 영양 값 반영 (PO2-02, docs/v2-nutrition.md 9장). 새 DB는 시드가, 이미 시드가 든 개발용·운영용 DB는
// 마이그레이션 0008_seed_ingredient_nutrition.sql이 같은 값을 넣는다.

const STATEMENTS = readFileSync(
  resolve(MIGRATIONS_FOLDER, "0008_seed_ingredient_nutrition.sql"),
  "utf8",
)
  .split("--> statement-breakpoint")
  .map((statement) => statement.trim())
  .filter((statement) => statement.length > 0);

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
  await seedTestOwner(test.db);
});

afterAll(async () => {
  await test.close();
});

async function nutritionRows() {
  return test.db
    .select({
      name: ingredients.name,
      kcal: ingredients.nutritionKcal,
      proteinG: ingredients.nutritionProteinG,
      carbG: ingredients.nutritionCarbG,
      fatG: ingredients.nutritionFatG,
      source: ingredients.nutritionSource,
    })
    .from(ingredients)
    .orderBy(asc(ingredients.id));
}

const EXPECTED = SEED_INGREDIENTS.map((ingredient) => {
  const entry = SEED_INGREDIENT_NUTRITION.find(
    (item) => item.name === ingredient.name,
  );
  return {
    name: ingredient.name,
    kcal: entry?.nutrition.kcal ?? null,
    proteinG: entry?.nutrition.proteinG ?? null,
    carbG: entry?.nutrition.carbG ?? null,
    fatG: entry?.nutrition.fatG ?? null,
    source: entry?.source ?? null,
  };
});

async function runMigration() {
  for (const statement of STATEMENTS) {
    await test.db.execute(sql.raw(statement));
  }
}

describe("B2-28 1번: 재료 영양 값 반영", () => {
  it("값은 단위가 있는 재료 18개에 하나씩이고, 단위가 없는 5개에는 없다", () => {
    expect(SEED_INGREDIENT_NUTRITION).toHaveLength(18);
    expect(STATEMENTS).toHaveLength(18);
    const withUnit = SEED_INGREDIENTS.filter((item) => item.unit !== null).map(
      (item) => item.name,
    );
    expect(SEED_INGREDIENT_NUTRITION.map((item) => item.name).sort()).toEqual(
      withUnit.sort(),
    );
  });

  it("9장의 대표 값이 그대로다 (등심 100 g당 309 / 18.60 / 0 / 24.45, 두부 1모 295 / 25 / 9.8 / 17, 단백질 파우더 1스쿱 116 / 20 / 4.67 / 1.33)", () => {
    const of = (name: string) =>
      SEED_INGREDIENT_NUTRITION.find((item) => item.name === name)?.nutrition;
    expect(of("등심")).toEqual({
      kcal: 309,
      proteinG: 18.6,
      carbG: 0,
      fatG: 24.45,
    });
    expect(of("두부")).toEqual({
      kcal: 295,
      proteinG: 25,
      carbG: 9.8,
      fatG: 17,
    });
    expect(of("단백질 파우더")).toEqual({
      kcal: 116,
      proteinG: 20,
      carbG: 4.67,
      fatG: 1.33,
    });
  });

  it("빈 DB에 마이그레이션을 전부 적용하고 시드를 넣으면 18개에 9장 값과 출처가 들어가고 5개는 비어 있다", async () => {
    expect(await nutritionRows()).toEqual(EXPECTED);
  });

  it("이미 시드가 든 DB(값이 비어 있거나 틀림)에 0008을 실행하면 18개가 9장 값으로 맞춰지고, 레시피 폼에서 만든 새 재료는 그대로다", async () => {
    await test.db.update(ingredients).set({
      nutritionKcal: null,
      nutritionProteinG: null,
      nutritionCarbG: null,
      nutritionFatG: null,
      nutritionSource: null,
    });
    await test.db
      .update(ingredients)
      .set({
        nutritionKcal: 1,
        nutritionProteinG: 1,
        nutritionCarbG: 1,
        nutritionFatG: 1,
        nutritionSource: "틀린 값",
      })
      .where(eq(ingredients.name, "등심"));
    await test.db.insert(ingredients).values({
      userId: TEST_OWNER,
      name: "테스트 닭다리",
      category: "protein",
      unit: "g",
      coupangQuery: "테스트 닭다리",
      nutritionKcal: 180,
      nutritionProteinG: 18,
      nutritionCarbG: 0,
      nutritionFatG: 12,
      nutritionSource: "직접 입력",
    });

    await runMigration();

    const rows = await nutritionRows();
    expect(rows.slice(0, EXPECTED.length)).toEqual(EXPECTED);
    expect(rows.at(-1)).toEqual({
      name: "테스트 닭다리",
      kcal: 180,
      proteinG: 18,
      carbG: 0,
      fatG: 12,
      source: "직접 입력",
    });
  });

  it("다시 실행해도 결과가 같다", async () => {
    const before = await nutritionRows();

    await runMigration();

    expect(await nutritionRows()).toEqual(before);
  });
});

describe("B2-28 3번: 시드 19개 레시피의 값과 추정 표시는 반영 전과 같다", () => {
  it("칼로리·단백질은 SPEC 4장, 탄수·지방은 PO2-01 추정치(추정 표시)다", async () => {
    const rows = await test.db
      .select({
        slot: recipes.slot,
        name: recipes.name,
        kcal: recipes.kcal,
        proteinG: recipes.proteinG,
        carbG: recipes.carbG,
        fatG: recipes.fatG,
        estimated: recipes.carbFatEstimated,
      })
      .from(recipes)
      .orderBy(asc(recipes.id));

    expect(rows).toEqual(
      SEED_RECIPES.map((recipe) => {
        const carbFat = SEED_RECIPE_CARB_FAT.find(
          (entry) => entry.slot === recipe.slot && entry.name === recipe.name,
        );
        return {
          slot: recipe.slot,
          name: recipe.name,
          kcal: recipe.kcal,
          proteinG: recipe.proteinG,
          carbG: carbFat === undefined ? null : roundCarbFat(carbFat.carbG),
          fatG: carbFat === undefined ? null : roundCarbFat(carbFat.fatG),
          estimated: true,
        };
      }),
    );
  });
});
