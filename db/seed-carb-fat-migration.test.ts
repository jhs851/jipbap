import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MIGRATIONS_FOLDER } from "./migrations-folder.ts";
import { roundCarbFat, SEED_RECIPE_CARB_FAT } from "./seed/recipe-carb-fat.ts";
import { seedLegacyUserDefaults } from "./seed/seed-database.ts";
import {
  createDatabaseMigratedUntil,
  LAST_BEFORE_RECIPE_MEAL,
} from "./testing/migrated-until.ts";
import { insertApprovedUser, TEST_OWNER } from "./testing/test-owner.ts";

// B2-11 1번: 시드 19개 레시피의 탄수·지방 추정치 (PO2-01, docs/v2-plan.md 7.5.1) "데이터 반영".
// 새 DB는 시드가, 이미 시드가 든 개발용·운영용 DB는 마이그레이션 0004_seed_carb_fat.sql이 같은 값을 넣는다.
// 0004는 레시피의 옛 slot 칸으로 레시피를 고른다. 그래서 끼니를 옮기기 전(v3 B3-23, 0028 전) 모양의 DB에서 시험한다.

const STATEMENTS = readFileSync(
  resolve(MIGRATIONS_FOLDER, "0004_seed_carb_fat.sql"),
  "utf8",
)
  .split("--> statement-breakpoint")
  .map((statement) => statement.trim())
  .filter((statement) => statement.length > 0);
/** 1번 문(칸 더하기)을 뺀 데이터 문들. */
const DATA_STATEMENTS = STATEMENTS.slice(1);

let test: Awaited<ReturnType<typeof createDatabaseMigratedUntil>>;

beforeAll(async () => {
  test = await createDatabaseMigratedUntil(LAST_BEFORE_RECIPE_MEAL);
  await insertApprovedUser(test.db, TEST_OWNER);
  await seedLegacyUserDefaults(test.db, TEST_OWNER);
});

afterAll(async () => {
  await test.close();
});

type CarbFatRow = {
  slot: string;
  name: string;
  carbG: number | null;
  fatG: number | null;
  estimated: boolean;
};

async function carbFatRows(): Promise<CarbFatRow[]> {
  const result = await test.db.execute(
    sql`select slot, name, carb_g as "carbG", fat_g as "fatG", carb_fat_estimated as estimated
      from recipes order by id`,
  );
  return (result as unknown as { rows: CarbFatRow[] }).rows;
}

const EXPECTED = SEED_RECIPE_CARB_FAT.map((entry) => ({
  slot: entry.slot,
  name: entry.name,
  carbG: roundCarbFat(entry.carbG),
  fatG: roundCarbFat(entry.fatG),
  estimated: true,
}));

async function runDataStatements() {
  for (const statement of DATA_STATEMENTS) {
    await test.db.execute(sql.raw(statement));
  }
}

describe("B2-11 1번: 시드 탄수·지방 추정치", () => {
  it("추정치 표는 시드 레시피 19개와 끼니·이름이 하나씩 맞는다", () => {
    expect(SEED_RECIPE_CARB_FAT).toHaveLength(19);
    expect(DATA_STATEMENTS).toHaveLength(19);
  });

  it("PO2-01 값을 반올림한 정수로 넣는다 (예: 소고기 안심 39.4 / 32.6 → 39 / 33)", () => {
    const ansim = SEED_RECIPE_CARB_FAT.find(
      (entry) => entry.name === "소고기 안심 + 밥",
    );
    expect(
      ansim && [roundCarbFat(ansim.carbG), roundCarbFat(ansim.fatG)],
    ).toEqual([39, 33]);
  });

  it("빈 DB에 마이그레이션을 전부 적용하고 시드를 넣으면 19개 모두 추정치가 들어가고 추정으로 표시된다", async () => {
    expect(await carbFatRows()).toEqual(EXPECTED);
  });

  it("이미 시드가 든 DB(값이 비어 있음)에 0004의 데이터 문을 실행하면 시드 19개에 같은 값이 들어가고, 직접 추가한 레시피는 비어 있다", async () => {
    // 0004 전의 상태로 되돌린다: 값과 추정 표시를 비우고, 심바가 직접 추가한 레시피를 하나 둔다
    await test.db.execute(
      sql`update recipes set carb_g = null, fat_g = null, carb_fat_estimated = false`,
    );
    await test.db.execute(
      sql`insert into recipes (user_id, name, slot, main_protein, kcal, protein_g)
        values (${TEST_OWNER}, '직접 추가한 레시피', 'dinner', 'chicken', 700, 60)`,
    );

    await runDataStatements();

    const rows = await carbFatRows();
    expect(rows.slice(0, 19)).toEqual(EXPECTED);
    expect(rows[19]).toEqual({
      slot: "dinner",
      name: "직접 추가한 레시피",
      carbG: null,
      fatG: null,
      estimated: false,
    });
  });

  it("다시 실행해도 결과가 같고, 앱에서 값을 고친 시드 레시피는 덮어쓰지 않는다", async () => {
    await test.db.execute(
      sql`update recipes set carb_g = 45, fat_g = 30, carb_fat_estimated = false
        where slot = 'lunch' and name = '소고기 안심 + 밥'`,
    );
    const before = await carbFatRows();

    await runDataStatements();

    expect(await carbFatRows()).toEqual(before);
    expect(before.find((row) => row.name === "소고기 안심 + 밥")).toMatchObject(
      {
        carbG: 45,
        fatG: 30,
        estimated: false,
      },
    );
  });
});
