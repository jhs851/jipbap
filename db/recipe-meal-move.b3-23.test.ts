import type { PGlite } from "@electric-sql/pglite";
import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { UserId } from "../domain/account.ts";
import type { RecipeMeal, Slot } from "../domain/recipe.ts";
import { movedMealOf } from "../domain/recipe-meal-move.ts";
import type { Database } from "./database.ts";
import { recipeIngredients, recipes } from "./schema.ts";
import { SEED_RECIPES } from "./seed/recipes.ts";
import {
  seedLegacyUserDefaults,
  seedUserDefaults,
} from "./seed/seed-database.ts";
import { insertWeekPlan } from "./testing/insert-week-plan.ts";
import {
  createDatabaseMigratedUntil,
  LAST_BEFORE_RECIPE_MEAL,
} from "./testing/migrated-until.ts";
import { insertApprovedUser } from "./testing/test-owner.ts";

// B3-23 끼니 여러 개: 이미 있는 사용자를 옮기는 마이그레이션(0028 meal 칸 → 0029 채우기 → 0030 slot 칸 빼기)과
// 기본 레시피(시드)의 끼니 값과 domain/recipe-meal-move.ts 규칙이 같은 결과인지 본다.
// 사용자: 심바(관리자, 승인됨), 다른 승인된 사용자 Y, 신청자 Z, 신청서 전 계정 W (tickets-v3 "계정 묶음 뒤의 사실" 4번).
// 자동화(db/ci/run.ts)가 부르는 drizzle migrate는 대기 중 마이그레이션 전부를 트랜잭션 하나로 적용한다 (migration-c 테스트와 같다).

const TIMEOUT = 300_000;
const SIMBA = "simba" as UserId;
const Y = "user-y" as UserId;
const Z = "applicant-z" as UserId;
const W = "incomplete-w" as UserId;
const NEW_USER = "approved-after" as UserId;

const DAY = [
  "제육볶음 + 밥",
  "셰이크 2스쿱 + 바나나",
  "연어 구이 + 밥",
] as const;
const PAIR_DAY = [
  "소고기 등심 + 밥",
  "셰이크 1스쿱 + 바나나",
  "돼지 목살 구이 + 밥",
] as const;

/** 끼니·사용자와 상관없이 비교하려고 다른 표의 줄은 통째로 JSON으로 읽는다 (레시피 표는 따로 본다). */
const UNCHANGED_TABLES = [
  "recipe_ingredients",
  "weekly_plans",
  "plan_items",
  "shopping_checks",
  "meal_ratings",
  "ingredients",
  "settings",
  "remembered_meals",
  "user",
] as const;

type Prepared = Awaited<ReturnType<typeof createDatabaseMigratedUntil>>;

async function insertUser(
  client: PGlite,
  id: UserId,
  status: "incomplete" | "pending" | "approved",
  role: "admin" | "user" = "user",
) {
  await client.query(
    `insert into "user" (id, name, email, status, role, applied_at, approved_at, age14_confirmed_at, terms_agreed_version, terms_agreed_at)
     values ($1, $1, $1 || '@example.com', $2, $3,
       case when $2 = 'incomplete' then null else now() end,
       case when $2 = 'approved' then now() else null end,
       case when $2 = 'incomplete' then null else now() end,
       case when $2 = 'incomplete' then null else 'v' end,
       case when $2 = 'incomplete' then null else now() end)`,
    [id, status, role],
  );
}

/** 옛 모양(slot 칸) 레시피 한 줄을 넣는다. */
async function insertLegacyRecipe(
  client: PGlite,
  owner: UserId,
  recipe: {
    name: string;
    slot: Slot;
    mainProtein: string | null;
    isActive?: boolean;
  },
): Promise<number> {
  const result = await client.query<{ id: number }>(
    `insert into recipes (user_id, name, slot, main_protein, kcal, protein_g, is_active)
     values ($1, $2, $3, $4, 700, 50, $5) returning id`,
    [
      owner,
      recipe.name,
      recipe.slot,
      recipe.mainProtein,
      recipe.isActive ?? true,
    ],
  );
  const id = result.rows[0]?.id;
  if (id === undefined) throw new Error("레시피를 넣지 못했다");
  return id;
}

/** 0028 전 상태(운영의 지금)의 DB: 네 계정과 각자의 데이터, 사용 흔적. */
async function preparePreMoveState(): Promise<Prepared> {
  const test = await createDatabaseMigratedUntil(LAST_BEFORE_RECIPE_MEAL);
  await insertUser(test.client, SIMBA, "approved", "admin");
  await insertUser(test.client, Y, "approved");
  await insertUser(test.client, Z, "pending");
  await insertUser(test.client, W, "incomplete");

  // 심바: 시드 + 직접 만든 같은 이름 쌍 + 직접 만든 레시피 + 이름을 고친 시드 레시피 + 비활성 레시피
  await seedLegacyUserDefaults(test.db, SIMBA);
  await insertLegacyRecipe(test.client, SIMBA, {
    name: "김치볶음밥",
    slot: "lunch",
    mainProtein: "pork",
  });
  await insertLegacyRecipe(test.client, SIMBA, {
    name: "김치볶음밥",
    slot: "dinner",
    mainProtein: "pork",
  });
  await insertLegacyRecipe(test.client, SIMBA, {
    name: "닭볶음탕 + 밥",
    slot: "dinner",
    mainProtein: "chicken",
    isActive: false,
  });
  await insertLegacyRecipe(test.client, SIMBA, {
    name: "고구마 스무디",
    slot: "snack",
    mainProtein: null,
  });
  // 운영에서 이름을 고친 시드 레시피(252행처럼): 저녁 "소고기 등심 + 밥"의 이름을 바꾸면 점심 쪽은 짝을 잃는다
  await test.client.query(
    `update recipes set name = '소고기 등심 스테이크 + 밥' where user_id = $1 and slot = 'dinner' and name = '소고기 등심 + 밥'`,
    [SIMBA],
  );
  // 비활성인 같은 이름 쌍의 한쪽도 짝으로 센다
  await test.client.query(
    `update recipes set is_active = false where user_id = $1 and slot = 'dinner' and name = '차돌박이 숙주볶음 + 밥'`,
    [SIMBA],
  );

  // 다른 승인된 사용자 Y: 시드 그대로 + Y만의 같은 이름 쌍. 심바의 "김치볶음밥" 쌍과 이름이 같은 한 끼는 Y에게는 짝이 없다
  await seedLegacyUserDefaults(test.db, Y);
  await insertLegacyRecipe(test.client, Y, {
    name: "김치볶음밥",
    slot: "lunch",
    mainProtein: "pork",
  });

  // 사용 흔적: 지난 주·이번 주 식단(확정), 장보기 체크, 평가, 기억해 둔 일정
  for (const [owner, weekStart] of [
    [SIMBA, "2026-11-23"],
    [SIMBA, "2026-11-30"],
    [Y, "2026-11-30"],
  ] as const) {
    await insertWeekPlan(test.db, {
      userId: owner,
      weekStart,
      status: "confirmed",
      days: {
        mon: DAY,
        tue: PAIR_DAY,
        wed: DAY,
        thu: PAIR_DAY,
        fri: DAY,
        sat: PAIR_DAY,
        sun: ["cheat", "셰이크 2스쿱 + 사과", "대구 구이 + 밥"],
      },
    });
  }
  for (const statement of [
    `insert into shopping_checks (plan_id, ingredient_id, have_at_home)
       select p.id, i.id, true from weekly_plans p join ingredients i on i.user_id = p.user_id where i.name in ('두부', '계란')`,
    `insert into meal_ratings (plan_id, date, slot, recipe_id, rating)
       select plan_id, date, slot, recipe_id, 'again' from plan_items where kind = 'recipe' and slot <> 'snack' and date < '2026-12-01'`,
    `insert into remembered_meals (user_id, date, slot, week_start, kind) values ('${SIMBA}', '2026-12-08', 'dinner', '2026-12-07', 'eat_out')`,
  ]) {
    await test.client.query(statement);
  }
  return test;
}

async function legacyRecipes(client: PGlite) {
  return (
    await client.query<{
      id: number;
      user_id: string;
      name: string;
      slot: Slot;
      is_active: boolean;
    }>(`select id, user_id, name, slot, is_active from recipes order by id`)
  ).rows;
}

async function snapshot(client: PGlite) {
  const out: Record<string, unknown[]> = {};
  for (const table of UNCHANGED_TABLES) {
    out[table] = (
      await client.query<{ row: unknown }>(
        // 기본 품목 표시(B3-29, 0033·0034)는 뒤 마이그레이션이 더하는 재료 칸이다. 그 결과는 db/fixed-staple-migration.b3-29.test.ts가 본다
        `select to_jsonb(t) - 'is_fixed_staple' - 'leftover_of_date' - 'leftover_of_slot' - 'previous_amount' - 'previous_unit' as row from public."${table}" t order by 1`,
      )
    ).rows.map(({ row }) => row);
  }
  // 레시피는 끼니 칸(slot → meal)만 바뀌고 나머지는 그대로다
  out.recipes = (
    await client.query<{ row: unknown }>(
      `select to_jsonb(t) - 'slot' - 'meal' - 'hidden_at' - 'two_meals' as row from public.recipes t order by id`,
    )
  ).rows.map(({ row }) => row);
  return out;
}

async function mealsAfter(client: PGlite) {
  return (
    await client.query<{
      id: number;
      user_id: string;
      name: string;
      meal: RecipeMeal;
    }>(`select id, user_id, name, meal from recipes order by id`)
  ).rows;
}

/** 시드에서 온 레시피를 사용자와 id에 상관없이 비교할 모양으로 읽는다 (이름·끼니·영양·재료). */
async function recipeShapes(db: Database, owner: UserId) {
  const rows = await db
    .select({
      id: recipes.id,
      name: recipes.name,
      meal: recipes.meal,
      mainProtein: recipes.mainProtein,
      kcal: recipes.kcal,
      proteinG: recipes.proteinG,
      carbG: recipes.carbG,
      fatG: recipes.fatG,
      isActive: recipes.isActive,
    })
    .from(recipes)
    .where(eq(recipes.userId, owner))
    .orderBy(asc(recipes.id));
  const shapes = [];
  for (const { id, ...row } of rows) {
    const lines = await db
      .select({ amount: recipeIngredients.amount })
      .from(recipeIngredients)
      .where(eq(recipeIngredients.recipeId, id))
      .orderBy(asc(recipeIngredients.ingredientId));
    shapes.push({ ...row, amounts: lines.map((line) => line.amount) });
  }
  return shapes.sort((a, b) =>
    `${a.meal}/${a.name}`.localeCompare(`${b.meal}/${b.name}`),
  );
}

describe("B3-23 5번: 기본 레시피(시드)의 끼니는 옮기기 규칙과 같다", () => {
  it("시드 19개의 meal이 SPEC 4장의 끼니를 movedMealOf로 옮긴 값과 같고, 점심만 3·저녁만 3·둘 다 9·간식 4다", () => {
    for (const recipe of SEED_RECIPES) {
      expect(movedMealOf(recipe, SEED_RECIPES), recipe.name).toBe(recipe.meal);
    }
    const count = (meal: RecipeMeal) =>
      SEED_RECIPES.filter((recipe) => recipe.meal === meal).length;
    expect([
      count("lunch"),
      count("dinner"),
      count("lunch_dinner"),
      count("snack"),
    ]).toEqual([3, 3, 9, 4]);
  });
});

describe("B3-23 2·4·5·6번: 이미 있는 사용자를 옮기는 마이그레이션", () => {
  it(
    "2번: 사용자마다 같은 이름 쌍은 지금 끼니 그대로, 나머지 점심·저녁은 둘 다, 간식은 간식 (비활성·직접 만든 레시피도 같은 규칙)",
    async () => {
      const test = await preparePreMoveState();
      try {
        const before = await legacyRecipes(test.client);
        await test.applyAll();
        const after = await mealsAfter(test.client);

        expect(after.map((row) => row.id)).toEqual(before.map((row) => row.id));
        for (const row of before) {
          const sameUser = before.filter(
            (other) => other.user_id === row.user_id,
          );
          expect(
            after.find((moved) => moved.id === row.id)?.meal,
            `${row.user_id} ${row.slot} ${row.name}`,
          ).toBe(movedMealOf(row, sameUser));
        }

        const mealOf = (owner: UserId, name: string) =>
          after
            .filter((row) => row.user_id === owner && row.name === name)
            .map((row) => row.meal)
            .sort();
        // 시드의 같은 이름 쌍 (한쪽이 비활성이어도 쌍이다)
        expect(mealOf(SIMBA, "차돌박이 숙주볶음 + 밥")).toEqual([
          "dinner",
          "lunch",
        ]);
        expect(mealOf(Y, "소고기 등심 + 밥")).toEqual(["dinner", "lunch"]);
        // 심바가 저녁 쪽 이름을 고쳐 짝을 잃은 점심 등심은 둘 다, 고친 저녁도 둘 다
        expect(mealOf(SIMBA, "소고기 등심 + 밥")).toEqual(["lunch_dinner"]);
        expect(mealOf(SIMBA, "소고기 등심 스테이크 + 밥")).toEqual([
          "lunch_dinner",
        ]);
        // 사용자가 만든 같은 이름 쌍, 사용자 안에서만 본다
        expect(mealOf(SIMBA, "김치볶음밥")).toEqual(["dinner", "lunch"]);
        expect(mealOf(Y, "김치볶음밥")).toEqual(["lunch_dinner"]);
        // 가벼운 저녁 둘(290행), 비활성 레시피, 간식
        expect(mealOf(SIMBA, "닭가슴살 스테이크 + 밥")).toEqual([
          "lunch_dinner",
        ]);
        expect(mealOf(SIMBA, "대구 구이 + 밥")).toEqual(["lunch_dinner"]);
        expect(mealOf(SIMBA, "닭볶음탕 + 밥")).toEqual(["lunch_dinner"]);
        expect(mealOf(SIMBA, "고구마 스무디")).toEqual(["snack"]);
        // 신청자·신청서 전 계정은 레시피가 없다 (승인 때 복사받는다)
        expect(
          after.some((row) => row.user_id === Z || row.user_id === W),
        ).toBe(false);
      } finally {
        await test.close();
      }
    },
    TIMEOUT,
  );

  it(
    "4번: 식단 칸·평가·장보기 체크·지난 주 데이터·재료·설정·계정의 줄 수와 값이 전과 같다 (레시피는 끼니 칸만 바뀐다)",
    async () => {
      const test = await preparePreMoveState();
      try {
        const before = await snapshot(test.client);
        expect(before.plan_items).toHaveLength(63);
        expect(before.meal_ratings.length).toBeGreaterThan(0);
        expect(before.shopping_checks.length).toBeGreaterThan(0);
        await test.applyAll();
        expect(await snapshot(test.client)).toEqual(before);
      } finally {
        await test.close();
      }
    },
    TIMEOUT,
  );

  it(
    "5번: 옮긴 Y의 기본 레시피와, 옮긴 뒤 승인된 새 사용자가 복사받은 기본 레시피가 같다",
    async () => {
      const test = await preparePreMoveState();
      try {
        await test.applyAll();
        await insertApprovedUser(test.db, NEW_USER);
        await seedUserDefaults(test.db, NEW_USER);

        const fresh = await recipeShapes(test.db, NEW_USER);
        const moved = (await recipeShapes(test.db, Y)).filter(
          (recipe) => recipe.name !== "김치볶음밥",
        );
        expect(fresh).toHaveLength(19);
        expect(moved).toEqual(fresh);
      } finally {
        await test.close();
      }
    },
    TIMEOUT,
  );

  it(
    "6번: 옮기는 도중 실패하면 일부 사용자만 옮겨진 상태로 남지 않는다 (meal 칸도 생기지 않고 마이그레이션 기록도 그대로)",
    async () => {
      const test = await preparePreMoveState();
      try {
        // 0029가 Y의 레시피를 고치려는 순간 실패하게 한다 (심바의 줄은 이미 고쳐진 뒤일 수 있다).
        // meal 칸은 0028이 만들므로 트리거는 줄을 JSON으로 읽어 칸이 없어도 만들어진다.
        await test.client.exec(`
          create function fail_on_user_y() returns trigger language plpgsql as $$
          begin
            if new.user_id = '${Y}' and (to_jsonb(new) ->> 'meal') is not null then
              raise exception 'Y를 옮기다 실패';
            end if;
            return new;
          end $$;
          create trigger fail_on_user_y before update on recipes
            for each row execute function fail_on_user_y();
        `);
        const migrationsBefore = (
          await test.client.query(
            `select count(*)::int as n from drizzle.__drizzle_migrations`,
          )
        ).rows;
        const before = await legacyRecipes(test.client);

        await expect(test.applyAll()).rejects.toThrow();

        expect(
          (
            await test.client.query(
              `select count(*)::int as n from drizzle.__drizzle_migrations`,
            )
          ).rows,
        ).toEqual(migrationsBefore);
        const columns = await test.client.query(
          `select column_name from information_schema.columns where table_name = 'recipes' and column_name in ('slot', 'meal') order by 1`,
        );
        expect(columns.rows).toEqual([{ column_name: "slot" }]);
        expect(await legacyRecipes(test.client)).toEqual(before);
      } finally {
        await test.close();
      }
    },
    TIMEOUT,
  );
});
