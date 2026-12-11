import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { MIGRATIONS_FOLDER } from "./migrations-folder.ts";
import { seedWithoutOwner } from "./seed/seed-database.ts";
import { insertWeekPlan } from "./testing/insert-week-plan.ts";
import { createDatabaseMigratedUntil } from "./testing/migrated-until.ts";

// B3-07 마이그레이션 B (기존 데이터를 심바 계정으로). docs/v3-auth-design.md 4장.
// A까지 적용된 DB(운영의 지금 상태)에 운영 모양 데이터와 계정을 넣고 B를 적용한다.

const LAST_A = "0018_owner_columns";
const B_FILE = "0019_multi_user_b.sql";
const TIMEOUT = 60_000;

const OWNED = [
  "settings",
  "ingredients",
  "recipes",
  "weekly_plans",
  "remembered_meals",
  "recipe_idempotency_keys",
] as const;
const V2_TABLES = [
  ...OWNED,
  "recipe_ingredients",
  "plan_items",
  "shopping_checks",
  "meal_ratings",
  "ingredient_coupang_products",
] as const;

type Prepared = Awaited<ReturnType<typeof createDatabaseMigratedUntil>>;

const DAY = [
  "제육볶음 + 밥",
  "셰이크 2스쿱 + 바나나",
  "연어 구이 + 밥",
] as const;

/** A 상태 DB + 시드 + 심바의 사용 흔적. */
async function prepare(): Promise<Prepared> {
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
  ]) {
    await test.client.query(statement);
  }
  return test;
}

async function addUser(
  client: PGlite,
  id: string,
  status: "incomplete" | "pending" = "pending",
): Promise<void> {
  const applied =
    status === "pending"
      ? "now(), now(), 'v', now()"
      : "null, null, null, null";
  await client.query(
    `insert into "user" (id, name, email, status, applied_at, age14_confirmed_at, terms_agreed_version, terms_agreed_at)
     values ('${id}', '${id}', '${id}@example.com', '${status}', ${applied})`,
  );
}

async function snapshot(client: PGlite) {
  const out: Record<string, unknown[]> = {};
  for (const table of V2_TABLES) {
    out[table] = (
      await client.query<{ row: unknown }>(
        // settings의 id 칸(예전 한 줄 고정 키)은 0021이 지운다(B3-11). 값 비교에서 뺀다
        // 레시피의 끼니 칸은 뒤 마이그레이션(v3 B3-23, recipe_meal)이 slot → meal로 바꾼다. 그 결과는 db/recipe-meal-move.b3-23.test.ts가 본다
        // 숨긴 시각(v3 B3-21)·기본 품목 표시(B3-29)·쿠팡 상품 이름(B3-55)·지난 분량(B3-68)도 뒤 마이그레이션이 더하는 칸이다 (옮기기 전에는 없다)
        `select to_jsonb(t) - 'user_id' - 'slot' - 'meal' - 'two_meals' - 'leftover_of_date' - 'leftover_of_slot' - 'hidden_at' - 'is_fixed_staple' - 'product_name' - 'previous_amount' - 'previous_unit'${table === "settings" ? " - 'id'" : ""} as row from public."${table}" t order by 1`,
      )
    ).rows.map(({ row }) => row);
  }
  return out;
}

async function owners(client: PGlite, table: string) {
  return (
    await client.query<{ user_id: string | null }>(
      `select distinct user_id from public."${table}"`,
    )
  ).rows.map((row) => row.user_id);
}

async function mode(client: PGlite) {
  return (
    await client.query<{ since: unknown }>(
      "select multi_user_since as since from app_state",
    )
  ).rows[0]?.since;
}

async function appliedCount(client: PGlite) {
  return (
    await client.query<{ n: number }>(
      "select count(*)::int as n from drizzle.__drizzle_migrations",
    )
  ).rows[0]?.n;
}

/** 마이그레이션 실패의 진짜 이유 (Drizzle은 "Failed query"로 감싸고 DB의 메시지를 cause에 둔다). 배포 기록에도 cause가 찍힌다. */
async function failureReason(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    const cause = (error as { cause?: { message?: string } }).cause;
    return cause?.message ?? String(error);
  }
  throw new Error("실패해야 하는데 성공했다");
}

describe("B3-07 마이그레이션 B", () => {
  it(
    "1·3번: 계정이 정확히 한 명이면 모든 줄이 그 계정의 것이 되고, 승인됨·관리자·AI 켜짐·자동 담기 켜짐, 줄과 값은 그대로, 전환 뒤 모드",
    async () => {
      const test = await prepare();
      try {
        await addUser(test.client, "simba");
        const before = await snapshot(test.client);
        await test.applyAll();

        expect(await snapshot(test.client)).toEqual(before);
        for (const table of OWNED) {
          const ids = await owners(test.client, table);
          // 빈 표(기억해 둔 일정 등이 비어 있으면)는 []
          expect(
            ids.filter((id) => id !== "simba"),
            table,
          ).toEqual([]);
        }
        const user = (
          await test.client.query<{
            status: string;
            role: string;
            ai_enabled: boolean;
            auto_cart_enabled: boolean;
          }>(
            `select status, role, ai_enabled, auto_cart_enabled from "user" where id = 'simba'`,
          )
        ).rows[0];
        expect(user).toEqual({
          status: "approved",
          role: "admin",
          ai_enabled: true,
          auto_cart_enabled: true,
        });
        expect(await owners(test.client, "settings")).toEqual(["simba"]);
        expect(await mode(test.client)).not.toBeNull();
      } finally {
        await test.close();
      }
    },
    TIMEOUT,
  );

  it.each([
    ["0명", [] as string[]],
    ["2명", ["simba", "stranger"]],
  ])(
    "2·5번: 계정이 %s이면 실패하고 아무것도 바뀌지 않으며, 한 명이 된 뒤 다음 배포에서 다시 하면 된다",
    async (_label, ids) => {
      const test = await prepare();
      try {
        for (const id of ids) await addUser(test.client, id);
        const before = await snapshot(test.client);
        const applied = await appliedCount(test.client);

        expect(await failureReason(test.applyAll)).toMatch(
          /계정이 정확히 한 명이어야 합니다 \(지금 \d명\)/,
        );
        expect(await snapshot(test.client)).toEqual(before);
        expect(await owners(test.client, "recipes")).toEqual([null]);
        expect(await mode(test.client)).toBeNull();
        expect(await appliedCount(test.client)).toBe(applied);

        // 낯선 계정을 지우거나(B 실패 절차) 심바가 가입한 뒤 다시 적용
        await test.client.query(`delete from "user"`);
        await addUser(test.client, "simba");
        await test.applyAll();
        expect(await owners(test.client, "recipes")).toEqual(["simba"]);
      } finally {
        await test.close();
      }
    },
    TIMEOUT,
  );

  it(
    "그 한 명이 아직 신청서 전이면 실패하고 아무것도 바뀌지 않는다",
    async () => {
      const test = await prepare();
      try {
        await addUser(test.client, "simba", "incomplete");
        expect(await failureReason(test.applyAll)).toMatch(
          /신청서를 내지 않았습니다/,
        );
        expect(await owners(test.client, "recipes")).toEqual([null]);
        expect(await mode(test.client)).toBeNull();
      } finally {
        await test.close();
      }
    },
    TIMEOUT,
  );

  it(
    "6번: B를 두 번 적용하면 두 번째는 아무것도 바꾸지 않는다 (그 사이 다른 신청자가 생겨도)",
    async () => {
      const test = await prepare();
      try {
        await addUser(test.client, "simba");
        await test.applyAll();
        const after = await snapshot(test.client);
        const since = await mode(test.client);
        await addUser(test.client, "later");
        await test.client.exec(
          readFileSync(join(MIGRATIONS_FOLDER, B_FILE), "utf8"),
        );
        expect(await snapshot(test.client)).toEqual(after);
        expect(await mode(test.client)).toEqual(since);
        const later = (
          await test.client.query<{ status: string }>(
            `select status from "user" where id = 'later'`,
          )
        ).rows[0];
        expect(later?.status).toBe("pending");
      } finally {
        await test.close();
      }
    },
    TIMEOUT,
  );
});
