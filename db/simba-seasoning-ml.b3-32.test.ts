import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { UserId } from "../domain/account.ts";
import type { Database } from "./database.ts";
import { MIGRATIONS_FOLDER } from "./migrations-folder.ts";
import { authUsers } from "./schema.ts";
import {
  createDatabaseMigratedUntil,
  tagBefore,
} from "./testing/migrated-until.ts";
import { insertApprovedUser } from "./testing/test-owner.ts";

// B3-32 심바 계정의 g 양념을 ml로 한 번 옮기기 (마이그레이션 simba_seasoning_ml, docs/b3-32-seasoning-ml.md).
// 운영 id(간장 186, 맛술 187, 고춧가루 185, 레시피 3·21)를 그대로 써서 운영 모양을 만든다.
// 계정: 심바(admin), 다른 승인된 사용자(같은 이름 "간장" g 재료), 신청자, 신청서 전 계정 (tickets-v3 "계정 묶음 뒤의 사실" 4번).
// 옛 모양 DB에는 지금 스키마 객체로 넣을 수 없어 SQL로 직접 넣는다.

const SUFFIX = "_simba_seasoning_ml";
const TIMEOUT = 60_000;
const SIMBA = "simba" as UserId;
const OTHER = "other-approved" as UserId;

function rowsOf<Row>(result: unknown): Row[] {
  return (result as { rows: Row[] }).rows;
}

function migrationStatements(): string[] {
  const journal = JSON.parse(
    readFileSync(join(MIGRATIONS_FOLDER, "meta", "_journal.json"), "utf8"),
  ) as { entries: { tag: string }[] };
  const tag = journal.entries.find((entry) => entry.tag.endsWith(SUFFIX))?.tag;
  if (tag === undefined) throw new Error(`없는 마이그레이션: ${SUFFIX}`);
  return readFileSync(join(MIGRATIONS_FOLDER, `${tag}.sql`), "utf8")
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
}

async function rerunMigration(db: Database): Promise<void> {
  for (const statement of migrationStatements()) {
    await db.execute(sql.raw(statement));
  }
}

async function insertIngredient(
  db: Database,
  row: {
    id: number;
    userId: UserId;
    name: string;
    nutrition?: boolean;
    packSize?: number;
  },
): Promise<void> {
  const nutrition = row.nutrition === true;
  await db.execute(
    sql`insert into ingredients (id, user_id, name, category, unit, is_staple, coupang_query,
      nutrition_kcal, nutrition_protein_g, nutrition_carb_g, nutrition_fat_g, nutrition_source, pack_size)
      overriding system value
      values (${row.id}, ${row.userId}, ${row.name}, 'veg_seasoning', 'g', true, ${row.name},
      ${nutrition ? 53 : null}, ${nutrition ? 8.1 : null}, ${nutrition ? 4.9 : null}, ${nutrition ? 0.6 : null},
      ${nutrition ? "라벨" : null}, ${row.packSize === undefined ? null : sql`array[${row.packSize}]::integer[]`})`,
  );
}

async function insertRecipe(
  db: Database,
  row: {
    id: number;
    userId: UserId;
    name: string;
    kcal: number;
    protein: number;
  },
): Promise<void> {
  await db.execute(
    sql`insert into recipes (id, user_id, name, meal, main_protein, kcal, protein_g)
      overriding system value
      values (${row.id}, ${row.userId}, ${row.name}, 'lunch_dinner', 'pork', ${row.kcal}, ${row.protein})`,
  );
}

async function insertLine(
  db: Database,
  recipeId: number,
  ingredientId: number,
  amount: number,
): Promise<void> {
  await db.execute(
    sql`insert into recipe_ingredients (recipe_id, ingredient_id, amount) values (${recipeId}, ${ingredientId}, ${amount})`,
  );
}

async function insertProduct(
  db: Database,
  ingredientId: number,
  unitAmount: number,
): Promise<void> {
  await db.execute(
    sql`insert into ingredient_coupang_products (ingredient_id, url, unit_amount) values (${ingredientId}, ${`https://www.coupang.com/vp/products/${ingredientId}`}, ${unitAmount})`,
  );
}

type IngredientRow = {
  id: number;
  user_id: string;
  name: string;
  unit: string | null;
  is_staple: boolean;
  coupang_query: string;
  nutrition_kcal: string | null;
  nutrition_protein_g: string | null;
  nutrition_carb_g: string | null;
  nutrition_fat_g: string | null;
  nutrition_source: string | null;
  pack_size: number[] | null;
  url: string | null;
  unit_amount: string | null;
};

async function ingredientsOf(db: Database, userId: string) {
  return rowsOf<IngredientRow>(
    await db.execute(
      sql`select i.id, i.user_id, i.name, i.unit, i.is_staple, i.coupang_query,
        i.nutrition_kcal, i.nutrition_protein_g, i.nutrition_carb_g, i.nutrition_fat_g, i.nutrition_source,
        i.pack_size, cp.url, cp.unit_amount
        from ingredients i left join ingredient_coupang_products cp on cp.ingredient_id = i.id
        where i.user_id = ${userId} order by i.id`,
    ),
  );
}

async function linesOf(db: Database, userId: string) {
  return rowsOf<{
    recipe_id: number;
    ingredient_id: number;
    amount: string | null;
    kcal: number;
    protein_g: number;
  }>(
    await db.execute(
      sql`select ri.recipe_id, ri.ingredient_id, ri.amount, r.kcal, r.protein_g
        from recipe_ingredients ri join recipes r on r.id = ri.recipe_id
        where r.user_id = ${userId} order by ri.recipe_id, ri.ingredient_id`,
    ),
  );
}

async function setRole(db: Database, userId: UserId, role: string) {
  await db.execute(sql`update "user" set role = ${role} where id = ${userId}`);
}

async function insertApplicantAndIncomplete(db: Database) {
  await db.insert(authUsers).values([
    {
      id: "applicant",
      name: "신청자",
      email: "a@example.com",
      status: "pending",
      appliedAt: new Date(),
      age14ConfirmedAt: new Date(),
      termsAgreedVersion: "test",
      termsAgreedAt: new Date(),
    },
    {
      id: "incomplete",
      name: "신청서 전",
      email: "i@example.com",
      status: "incomplete",
    },
  ]);
}

/** 운영 모양: 심바(admin)의 고춧가루 185·간장 186·맛술 187, 레시피 3(제육볶음)·21(오징어볶음), 다른 사용자의 간장. */
async function createProductionShape() {
  const old = await createDatabaseMigratedUntil(tagBefore(SUFFIX));
  const { db } = old;
  await insertApprovedUser(db, SIMBA);
  await setRole(db, SIMBA, "admin");
  await insertApprovedUser(db, OTHER);
  await setRole(db, OTHER, "user");
  await insertApplicantAndIncomplete(db);

  await insertIngredient(db, { id: 185, userId: SIMBA, name: "고춧가루" });
  // 운영의 간장·맛술은 영양·묶음·쿠팡이 비어 있다. 비우는 규칙을 확인하려고 간장에는 값을 채운다.
  await insertIngredient(db, {
    id: 186,
    userId: SIMBA,
    name: "간장",
    nutrition: true,
    packSize: 500,
  });
  await insertIngredient(db, { id: 187, userId: SIMBA, name: "맛술" });
  await insertProduct(db, 186, 500);
  await insertRecipe(db, {
    id: 3,
    userId: SIMBA,
    name: "제육볶음 + 밥",
    kcal: 650,
    protein: 42,
  });
  await insertRecipe(db, {
    id: 21,
    userId: SIMBA,
    name: "오징어볶음 + 밥",
    kcal: 600,
    protein: 40,
  });
  for (const [recipeId, ingredientId] of [
    [21, 185],
    [3, 185],
    [21, 186],
    [3, 186],
    [3, 187],
  ] as const) {
    await insertLine(db, recipeId, ingredientId, 10);
  }

  // 다른 승인된 사용자: 같은 이름 "간장"(g), 쿠팡 상품, 레시피 줄 10 g
  await insertIngredient(db, {
    id: 300,
    userId: OTHER,
    name: "간장",
    nutrition: true,
    packSize: 500,
  });
  await insertProduct(db, 300, 500);
  await insertRecipe(db, {
    id: 50,
    userId: OTHER,
    name: "제육볶음 + 밥",
    kcal: 650,
    protein: 42,
  });
  await insertLine(db, 50, 300, 10);
  return old;
}

describe("B3-32 심바 계정 간장·맛술 ml 옮기기", () => {
  it(
    "심바의 간장·맛술은 ml, 세 줄은 15, 영양·묶음·쿠팡 1개의 양은 비고 쿠팡 주소·상시 재고는 남는다. 고춧가루와 레시피 칼로리·단백질은 그대로다",
    async () => {
      const old = await createProductionShape();
      const before = await ingredientsOf(old.db, SIMBA);
      const linesBefore = await linesOf(old.db, SIMBA);
      await old.applyAll();

      const after = await ingredientsOf(old.db, SIMBA);
      const byId = new Map(after.map((row) => [row.id, row]));
      for (const id of [186, 187]) {
        const row = byId.get(id);
        const was = before.find((item) => item.id === id);
        expect(row?.unit, `${id}`).toBe("ml");
        expect(
          [
            row?.nutrition_kcal,
            row?.nutrition_protein_g,
            row?.nutrition_carb_g,
            row?.nutrition_fat_g,
            row?.nutrition_source,
            row?.pack_size,
            row?.unit_amount,
          ],
          `${id}`,
        ).toEqual([null, null, null, null, null, null, null]);
        expect(row?.is_staple, `${id}`).toBe(true);
        expect(row?.name, `${id}`).toBe(was?.name);
        expect(row?.coupang_query, `${id}`).toBe(was?.coupang_query);
        expect(row?.url, `${id}`).toBe(was?.url);
      }
      expect(byId.get(186)?.url).toBe(
        "https://www.coupang.com/vp/products/186",
      );
      // 고춧가루는 그대로
      expect(byId.get(185)).toEqual(before.find((row) => row.id === 185));

      const linesAfter = await linesOf(old.db, SIMBA);
      expect(
        linesAfter.map((line) => [
          line.recipe_id,
          line.ingredient_id,
          Number(line.amount),
        ]),
      ).toEqual([
        [3, 185, 10],
        [3, 186, 15],
        [3, 187, 15],
        [21, 185, 10],
        [21, 186, 15],
      ]);
      // 레시피에 저장된 칼로리·단백질은 그대로 (인수 조건 5)
      expect(
        linesAfter.map((line) => [line.recipe_id, line.kcal, line.protein_g]),
      ).toEqual(
        linesBefore.map((line) => [line.recipe_id, line.kcal, line.protein_g]),
      );
      await old.close();
    },
    TIMEOUT,
  );

  it(
    "다른 계정의 재료·레시피 줄은 수와 값이 같고, 신청자·신청서 전 계정에는 줄이 생기지 않는다",
    async () => {
      const old = await createProductionShape();
      const ingredientsBefore = await ingredientsOf(old.db, OTHER);
      const linesBefore = await linesOf(old.db, OTHER);
      await old.applyAll();
      expect(await ingredientsOf(old.db, OTHER)).toEqual(ingredientsBefore);
      expect(await linesOf(old.db, OTHER)).toEqual(linesBefore);
      const counts = rowsOf<{ n: number }>(
        await old.db.execute(
          sql`select (select count(*) from ingredients where user_id in ('applicant', 'incomplete'))::int
            + (select count(*) from recipes where user_id in ('applicant', 'incomplete'))::int as n`,
        ),
      );
      expect(counts[0]?.n).toBe(0);
      await old.close();
    },
    TIMEOUT,
  );

  it(
    "다시 돌려도 두 번 바뀌지 않는다: 옮긴 뒤 심바가 다시 넣은 쿠팡 1개의 양·영양도 지우지 않는다",
    async () => {
      const old = await createProductionShape();
      await old.applyAll();
      // 옮긴 뒤 심바가 앱에서 다시 넣은 값
      await old.db.execute(
        sql`update ingredient_coupang_products set unit_amount = 500 where ingredient_id = 186`,
      );
      await old.db.execute(
        sql`update ingredients set nutrition_kcal = 100, nutrition_protein_g = 9, nutrition_carb_g = 5, nutrition_fat_g = 0, nutrition_source = '라벨' where id = 186`,
      );
      await old.db.execute(
        sql`update recipe_ingredients set amount = 10 where recipe_id = 3 and ingredient_id = 187`,
      );
      const once = {
        ingredients: await ingredientsOf(old.db, SIMBA),
        lines: await linesOf(old.db, SIMBA),
        other: await ingredientsOf(old.db, OTHER),
      };
      await rerunMigration(old.db);
      expect({
        ingredients: await ingredientsOf(old.db, SIMBA),
        lines: await linesOf(old.db, SIMBA),
        other: await ingredientsOf(old.db, OTHER),
      }).toEqual(once);
      await old.close();
    },
    TIMEOUT,
  );

  it(
    "같은 id라도 주인이 admin이 아니면 아무것도 바뀌지 않는다",
    async () => {
      const old = await createProductionShape();
      await setRole(old.db, SIMBA, "user");
      const before = {
        ingredients: await ingredientsOf(old.db, SIMBA),
        lines: await linesOf(old.db, SIMBA),
      };
      await old.applyAll();
      expect({
        ingredients: await ingredientsOf(old.db, SIMBA),
        lines: await linesOf(old.db, SIMBA),
      }).toEqual(before);
      await old.close();
    },
    TIMEOUT,
  );
});
