import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSeededDatabase } from "../data/testing/seeded-database.ts";
import {
  type Backup,
  exportBackup,
  readBackup,
  restoreBackup,
  writeBackup,
} from "./backup/backup-data.ts";
import { MIGRATIONS_FOLDER } from "./migrations-folder.ts";
import * as schema from "./schema.ts";
import { SEED_RECIPES } from "./seed/recipes.ts";
import { insertWeekPlan } from "./testing/insert-week-plan.ts";

// B3-06 마이그레이션 A (계정 표와 "누구의 것" 칸). docs/v3-auth-design.md 4장.
//
// 운영 DB는 지금 v2 마지막 마이그레이션(0014)까지 적용돼 있다. 그 상태의 DB에 운영과 같은 모양의 데이터
// (시드 + 심바가 추가한 레시피, 식단, 장보기 체크, 평가, 기억해 둔 일정, 쿠팡 상품, AI 잠금 실패 기록)를 넣고,
// A(0015~)를 적용해 2번(줄이 그대로, 새 칸은 빔)과 4번(운영 모양 데이터에 적용)을 본다.
// "개발 DB에 처음부터 끝까지"는 메모리 DB(PGlite)로 본다. 실제 개발·운영 DB 적용은 심바·리더십이 정한 때 한다.

/** v2 마지막 마이그레이션. 운영 DB가 지금 여기까지 적용돼 있다. */
const LAST_V2_MIGRATION = "0014_recipe_steps";
/** 마이그레이션 A의 끝. */
const LAST_A_MIGRATION = "0018_owner_columns";

/** v2 표 (넣는 순서: 참조되는 표가 먼저). */
const V2_TABLES = [
  "settings",
  "ingredients",
  "recipes",
  "recipe_ingredients",
  "weekly_plans",
  "plan_items",
  "shopping_checks",
  "meal_ratings",
  "remembered_meals",
  "ingredient_coupang_products",
  "recipe_idempotency_keys",
] as const;

/** A가 user_id를 더하는 표 (설계 2장의 "user_id 직접"). */
const OWNED_TABLES = [
  "settings",
  "ingredients",
  "recipes",
  "weekly_plans",
  "remembered_meals",
  "recipe_idempotency_keys",
] as const;

type Journal = { entries: { tag: string }[] };

/** recipes 줄 t의 옛 slot: 끼니 하나면 그 끼니, 둘 다면 SPEC 4장의 끼니(시드에 없는 이름은 점심). */
const LEGACY_SLOT_SQL = `case when t.meal <> 'lunch_dinner' then t.meal when t.name in (${SEED_RECIPES.filter(
  (recipe) => recipe.meal === "lunch_dinner" && recipe.slot === "dinner",
)
  .map((recipe) => `'${recipe.name}'`)
  .join(", ")}) then 'dinner' else 'lunch' end`;

let folder: string;
let old: PGlite;
const beforeCounts: Record<string, number> = {};
const beforeRows: Record<string, unknown[]> = {};
/** 자동화가 A 직전에 만드는 백업 (새 커밋의 코드로 0014 상태 DB를 백업한다). */
let preBackup: Backup;

async function rowsOf(client: PGlite, table: string): Promise<unknown[]> {
  const result = await client.query<{ row: Record<string, unknown> }>(
    `select to_jsonb(t) - 'user_id' as row from public."${table}" t order by 1`,
  );
  return result.rows.map(({ row }) => row);
}

beforeAll(async () => {
  // 1. 운영 모양의 데이터: 지금 스키마의 메모리 DB에 시드와 심바의 사용 흔적을 넣는다
  const full = await createSeededDatabase();
  await insertWeekPlan(full.db, {
    weekStart: "2026-11-23",
    status: "confirmed",
    days: Object.fromEntries(
      (["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const).map(
        (weekday) => [
          weekday,
          ["제육볶음 + 밥", "셰이크 2스쿱 + 바나나", "연어 구이 + 밥"],
        ],
      ),
    ) as never,
  });
  for (const statement of [
    // 심바가 추가한 레시피: 저녁 레시피 하나를 이름만 바꿔 복사한다
    `insert into recipes overriding system value
     select (jsonb_populate_record(null::recipes, to_jsonb(r) || jsonb_build_object('id', (select max(id) + 1 from recipes), 'name', '심바 레시피'))).*
     from recipes r where meal = 'dinner' limit 1`,
    `insert into shopping_checks (plan_id, ingredient_id, have_at_home) select (select id from weekly_plans limit 1), id, true from ingredients limit 2`,
    `insert into meal_ratings (plan_id, date, slot, recipe_id, rating) select plan_id, date, slot, recipe_id, 'again' from plan_items where slot = 'lunch' and kind = 'recipe' limit 2`,
    `insert into remembered_meals (user_id, date, slot, week_start, kind) values ('test-owner', '2026-12-08', 'dinner', '2026-12-07', 'eat_out')`,
    `insert into ingredient_coupang_products (ingredient_id, url) select id, 'https://www.coupang.com/vp/products/1' from ingredients limit 1`,
    `insert into recipe_idempotency_keys (key, recipe_id, user_id) select 'key-1', id, user_id from recipes limit 1`,
  ]) {
    await full.client.query(statement);
  }

  // 2. 운영과 같은 마이그레이션 상태(0014까지)의 DB
  folder = mkdtempSync(join(tmpdir(), "jipbap-migration-a-"));
  cpSync(MIGRATIONS_FOLDER, folder, { recursive: true });
  const journalPath = join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as Journal;
  const lastIndex = journal.entries.findIndex(
    (entry) => entry.tag === LAST_V2_MIGRATION,
  );
  expect(lastIndex).toBeGreaterThan(0);
  writeFileSync(
    journalPath,
    JSON.stringify({
      ...journal,
      entries: journal.entries.slice(0, lastIndex + 1),
    }),
  );
  old = new PGlite();
  await migrate(drizzle(old, { schema }), { migrationsFolder: folder });

  // 3. 데이터를 옮긴다 (v2 칸만. 옛 DB에 없는 칸은 버려진다)
  for (const table of V2_TABLES) {
    // 지금 스키마의 settings에는 id 칸이 없다(B3-11에서 user_id가 키). 0014 DB의 한 줄 고정 키 id = 1을 붙인다
    // 지금 스키마의 recipes에는 옛 slot 칸 대신 meal 칸이 있다(v3 B3-23). 둘 다인 시드 레시피는 SPEC 4장의 끼니로 되돌린다
    const row =
      table === "settings"
        ? `to_jsonb(t) || '{"id": 1}'`
        : table === "recipes"
          ? `to_jsonb(t) - 'meal' || jsonb_build_object('slot', ${LEGACY_SLOT_SQL})`
          : "t";
    const rows = await full.client.query<{ rows: unknown }>(
      `select coalesce(json_agg(${row}), '[]'::json) as rows from public."${table}" t`,
    );
    await old.query(
      `insert into public."${table}" overriding system value
       select * from json_populate_recordset(null::public."${table}", $1::json)`,
      [JSON.stringify(rows.rows[0]?.rows ?? [])],
    );
    const identity = await old.query<{ column_name: string }>(
      `select column_name from information_schema.columns
       where table_schema = 'public' and table_name = $1 and is_identity = 'YES'`,
      [table],
    );
    for (const { column_name: column } of identity.rows) {
      await old.query(
        `select setval(pg_get_serial_sequence('public."${table}"', '${column}'),
           coalesce((select max("${column}") from public."${table}"), 1))`,
      );
    }
  }
  await full.close();

  for (const table of V2_TABLES) {
    beforeRows[table] = await rowsOf(old, table);
    beforeCounts[table] = beforeRows[table].length;
  }

  // 4. 자동화의 순서대로 A 직전 백업 (이 커밋의 백업 코드로). 같은 DB에 다시 복원해도 된다
  preBackup = await exportBackup(drizzle(old, { schema }), "prod");
  writeBackup(join(folder, "backup"), preBackup);
  await restoreBackup(
    drizzle(old, { schema }),
    readBackup(join(folder, "backup")),
  );

  // 5. A 적용 (0015~0018). B(0019)는 계정이 필요해서 따로 본다 (db/migration-b.b3-07.test.ts)
  const aFolder = join(folder, "until-a");
  cpSync(MIGRATIONS_FOLDER, aFolder, { recursive: true });
  const aJournalPath = join(aFolder, "meta", "_journal.json");
  const aJournal = JSON.parse(readFileSync(aJournalPath, "utf8")) as Journal;
  const lastA = aJournal.entries.findIndex(
    (entry) => entry.tag === LAST_A_MIGRATION,
  );
  expect(lastA).toBeGreaterThan(lastIndex);
  writeFileSync(
    aJournalPath,
    JSON.stringify({
      ...aJournal,
      entries: aJournal.entries.slice(0, lastA + 1),
    }),
  );
  await migrate(drizzle(old, { schema }), { migrationsFolder: aFolder });
}, 60_000);

afterAll(async () => {
  await old?.close();
  if (folder !== undefined) rmSync(folder, { recursive: true, force: true });
});

describe("B3-06 마이그레이션 A", () => {
  it("운영 모양의 데이터가 표마다 있다 (빈 표로 시험하지 않는다)", () => {
    for (const table of V2_TABLES) {
      expect(beforeCounts[table], table).toBeGreaterThan(0);
    }
  });

  it("1번: A 직전 백업이 된다 (아직 없는 계정 표는 빼고 v2 표를 모두 담는다)", () => {
    expect(Object.keys(preBackup.manifest.rowCounts).sort()).toEqual(
      [...V2_TABLES].sort(),
    );
    for (const table of V2_TABLES) {
      expect(preBackup.manifest.rowCounts[table], table).toBe(
        beforeCounts[table],
      );
    }
  });

  it("2번: 기존 표의 모든 줄이 그대로다 (줄 수와 값이 A 전과 같다)", async () => {
    for (const table of V2_TABLES) {
      expect(await rowsOf(old, table), table).toEqual(beforeRows[table]);
    }
  });

  it("2번: 새 칸(user_id)은 모든 줄에서 비어 있다", async () => {
    for (const table of OWNED_TABLES) {
      const result = await old.query<{ filled: number }>(
        `select count(user_id)::int as filled from public."${table}"`,
      );
      expect(result.rows[0]?.filled, table).toBe(0);
    }
  });

  it("A 뒤에는 계정 표가 비어 있고 전환 전 모드다 (지금 앱이 그대로 쓴다)", async () => {
    const users = await old.query<{ count: number }>(
      `select count(*)::int as count from "user"`,
    );
    expect(users.rows[0]?.count).toBe(0);
    const state = await old.query<{ since: string | null }>(
      "select multi_user_since as since from app_state",
    );
    expect(state.rows).toEqual([{ since: null }]);
  });

  it("3번의 서버 쪽: A 뒤에도 v2 data 함수가 기존 데이터를 그대로 읽는다", async () => {
    // data 함수는 이 브랜치(v3/after-b)에서 사용자별이 됐다(B3-10·B3-11). 주인 없는 줄은 B가 채운 뒤에야 누군가의 것이다.
    // A 운영 코드(main)의 v2 함수가 읽는 것과 같은 질의(주인 조건 없는 설정 id = 1 한 줄, 전체 레시피 목록)로 본다.
    const settings = await old.query<{ daily_kcal: number }>(
      "select daily_kcal from settings where id = 1",
    );
    expect(settings.rows[0]?.daily_kcal).toBeGreaterThan(0);
    const rows = await old.query<{ name: string }>("select name from recipes");
    const names = rows.rows.map((recipe) => recipe.name);
    expect(names).toContain("심바 레시피");
  });
});
