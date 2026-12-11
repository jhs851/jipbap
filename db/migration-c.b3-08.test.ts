import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { MIGRATIONS_FOLDER } from "./migrations-folder.ts";
import { seedWithoutOwner } from "./seed/seed-database.ts";
import { insertWeekPlan } from "./testing/insert-week-plan.ts";
import { createDatabaseMigratedUntil } from "./testing/migrated-until.ts";

// B3-08 마이그레이션 C (빈 주인 금지와 계정별 고유 조건). docs/v3-auth-design.md 2·4장.
// B와 C는 같은 배포다. 자동화(db/ci/run.ts)가 부르는 drizzle migrate는 대기 중 마이그레이션 전부를 트랜잭션 하나로 적용한다
// (drizzle-orm 0.45.4 pg-core/dialect.js의 migrate: session.transaction 안에서 파일을 차례로 실행). 그래서 여기서도 applyAll 한 번으로 본다.

const LAST_A = "0018_owner_columns";
const LAST_V2 = "0014_recipe_steps";
const TIMEOUT = 60_000;
const OWNED = [
  "settings",
  "ingredients",
  "recipes",
  "weekly_plans",
  "remembered_meals",
  "recipe_idempotency_keys",
] as const;
const ALL_V2 = [
  ...OWNED,
  "recipe_ingredients",
  "plan_items",
  "shopping_checks",
  "meal_ratings",
  "ingredient_coupang_products",
] as const;
const DAY = [
  "제육볶음 + 밥",
  "셰이크 2스쿱 + 바나나",
  "연어 구이 + 밥",
] as const;

type Prepared = Awaited<ReturnType<typeof createDatabaseMigratedUntil>>;

/** A 상태(운영의 지금) DB + 시드 + 사용 흔적 + 신청을 마친 계정 한 명(심바). */
async function prepareAState(): Promise<Prepared> {
  const test = await createDatabaseMigratedUntil(LAST_A);
  await seedWithoutOwner(test.db);
  await insertWeekPlan(test.db, {
    weekStart: "2026-11-23",
    status: "confirmed",
    days: {
      mon: DAY,
      tue: DAY,
      wed: DAY,
      thu: DAY,
      fri: DAY,
      sat: DAY,
      sun: DAY,
    },
  });
  for (const statement of [
    `insert into shopping_checks (plan_id, ingredient_id, have_at_home) select (select id from weekly_plans limit 1), id, true from ingredients limit 2`,
    `insert into meal_ratings (plan_id, date, slot, recipe_id, rating) select plan_id, date, slot, recipe_id, 'again' from plan_items where slot = 'lunch' and kind = 'recipe' limit 1`,
    `insert into remembered_meals (date, slot, week_start, kind) values ('2026-12-08', 'dinner', '2026-12-07', 'eat_out')`,
    `insert into ingredient_coupang_products (ingredient_id, url) select id, 'https://www.coupang.com/vp/products/1' from ingredients limit 1`,
    `insert into recipe_idempotency_keys (key, recipe_id) select 'key-1', id from recipes limit 1`,
    `insert into ai_unlock_failures (failed_at) values (now())`,
    `insert into "user" (id, name, email, status, applied_at, age14_confirmed_at, terms_agreed_version, terms_agreed_at)
     values ('simba', 'simba', 'simba@example.com', 'pending', now(), now(), 'v', now())`,
  ]) {
    await test.client.query(statement);
  }
  return test;
}

/** 표마다 줄 (주인 칸과 settings의 옛 id 칸은 뺀다). 값이 그대로인지 본다. */
async function snapshot(client: PGlite) {
  const out: Record<string, unknown[]> = {};
  for (const table of ALL_V2) {
    const drop = table === "settings" ? " - 'id'" : "";
    out[table] = (
      await client.query<{ row: unknown }>(
        // 레시피의 끼니 칸은 뒤 마이그레이션(v3 B3-23, recipe_meal)이 slot → meal로 바꾼다. 그 결과는 db/recipe-meal-move.b3-23.test.ts가 본다
        // 숨긴 시각(v3 B3-21)·기본 품목 표시(B3-29)·쿠팡 상품 이름(B3-55)도 뒤 마이그레이션이 더하는 칸이다 (옮기기 전에는 없다)
        `select to_jsonb(t) - 'user_id' - 'slot' - 'meal' - 'two_meals' - 'leftover_of_date' - 'leftover_of_slot' - 'hidden_at' - 'is_fixed_staple' - 'product_name' - 'previous_amount' - 'previous_unit'${drop} as row from public."${table}" t order by 1`,
      )
    ).rows.map(({ row }) => row);
  }
  return out;
}

async function nullable(client: PGlite, table: string) {
  return (
    await client.query<{ is_nullable: string }>(
      `select is_nullable from information_schema.columns where table_schema = 'public' and table_name = $1 and column_name = 'user_id'`,
      [table],
    )
  ).rows[0]?.is_nullable;
}

async function appliedCount(client: PGlite) {
  return (
    await client.query<{ n: number }>(
      "select count(*)::int as n from drizzle.__drizzle_migrations",
    )
  ).rows[0]?.n;
}

async function constraintNames(client: PGlite, table: string) {
  return (
    await client.query<{ name: string }>(
      `select conname as name from pg_constraint where conrelid = $1::regclass and contype in ('u', 'p') order by 1`,
      [`public.${table}`],
    )
  ).rows.map((row) => row.name);
}

async function failureReason(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    const cause = (error as { cause?: { message?: string } }).cause;
    return cause?.message ?? String(error);
  }
  throw new Error("실패해야 하는데 성공했다");
}

/** 마이그레이션 파일 하나를 기록 없이 실행한다 (B만 먼저 돈 상태를 만들기 위해). */
async function runFile(client: PGlite, file: string) {
  const text = readFileSync(join(MIGRATIONS_FOLDER, file), "utf8");
  for (const statement of text.split("--> statement-breakpoint")) {
    await client.exec(statement);
  }
}

describe("B3-08 마이그레이션 C (B와 같은 트랜잭션)", () => {
  it(
    "1·4번: A 상태 DB에 B~C를 한 번에 적용하면 여섯 표의 주인 칸이 not null, 재료 이름은 사람마다 고유, 줄과 값은 그대로다",
    async () => {
      const test = await prepareAState();
      try {
        const before = await snapshot(test.client);
        await test.applyAll();

        expect(await snapshot(test.client)).toEqual(before);
        for (const table of OWNED) {
          expect(await nullable(test.client, table), table).toBe("NO");
          const owners = await test.client.query<{ user_id: string }>(
            `select distinct user_id from public."${table}"`,
          );
          expect(
            owners.rows.map((row) => row.user_id),
            table,
          ).toEqual(["simba"]);
        }
        expect(await constraintNames(test.client, "ingredients")).toEqual([
          "ingredients_pkey",
          "ingredients_user_name_unique",
        ]);

        // 1번: 주인이 빈 줄은 DB가 거절한다
        await expect(
          test.client.query(
            `insert into recipes (name, slot, main_protein, kcal, protein_g) values ('주인 없음', 'lunch', 'pork', 600, 40)`,
          ),
        ).rejects.toThrow(/null value in column "user_id"/);
        // 같은 이름 재료: 다른 사람은 되고, 같은 사람은 안 된다
        await test.client.query(
          `insert into "user" (id, name, email) values ('other', 'other', 'other@example.com')`,
        );
        await test.client.query(
          `insert into ingredients (user_id, name, category, unit, coupang_query) values ('other', '양파', 'veg_seasoning', '개', '양파')`,
        );
        await expect(
          test.client.query(
            `insert into ingredients (user_id, name, category, unit, coupang_query) values ('simba', '양파', 'veg_seasoning', '개', '양파')`,
          ),
        ).rejects.toThrow(/ingredients_user_name_unique/);
      } finally {
        await test.close();
      }
    },
    TIMEOUT,
  );

  it(
    "3번: B 뒤에 주인이 빈 줄이 있으면(B가 덜 됨) C가 이유를 남기고 실패하고, 그 배포의 마이그레이션은 하나도 적용되지 않는다",
    async () => {
      const test = await prepareAState();
      try {
        // B만 먼저 돈 상태: B 파일을 기록 없이 실행한 뒤(다시 돌아도 아무것도 하지 않는다) 주인 없는 재료를 하나 넣는다
        await runFile(test.client, "0019_multi_user_b.sql");
        await test.client.query(
          `insert into ingredients (name, category, unit, coupang_query) values ('주인 없는 재료', 'protein', 'g', '주인 없는 재료')`,
        );
        const before = await snapshot(test.client);
        const applied = await appliedCount(test.client);

        expect(await failureReason(test.applyAll)).toMatch(
          /\[마이그레이션 C\] 주인이 빈 줄이 있습니다/,
        );
        expect(await snapshot(test.client)).toEqual(before);
        expect(await appliedCount(test.client)).toBe(applied);
        expect(await nullable(test.client, "ingredients")).toBe("YES");
        // 0021(설정 키)도 함께 되돌아갔다: settings의 옛 id 칸이 남아 있다
        expect(await constraintNames(test.client, "settings")).toContain(
          "settings_pkey",
        );
        const idColumn = await test.client.query(
          `select 1 from information_schema.columns where table_name = 'settings' and column_name = 'id'`,
        );
        expect(idColumn.rows).toHaveLength(1);
      } finally {
        await test.close();
      }
    },
    TIMEOUT,
  );

  it(
    "0014 상태(v2) DB에 A~C를 한 번에 적용하면 계정이 없어 B에서 멈추고, A까지 포함해 하나도 적용되지 않는다",
    async () => {
      const test = await createDatabaseMigratedUntil(LAST_V2);
      try {
        await test.client.query(
          `insert into settings (daily_kcal, daily_protein_g, cheat_weekday, cheat_slot) values (1800, 165, 'sun', 'lunch')`,
        );
        const applied = await appliedCount(test.client);

        expect(await failureReason(test.applyAll)).toMatch(
          /계정이 정확히 한 명이어야 합니다 \(지금 0명\)/,
        );
        expect(await appliedCount(test.client)).toBe(applied);
        const userTable = await test.client.query<{ found: string | null }>(
          `select to_regclass('public.user')::text as found`,
        );
        expect(userTable.rows[0]?.found).toBeNull();
      } finally {
        await test.close();
      }
    },
    TIMEOUT,
  );
});
