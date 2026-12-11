import { PGlite } from "@electric-sql/pglite";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MIGRATIONS_FOLDER } from "./migrations-folder.ts";
import * as schema from "./schema.ts";
import { ingredients, weeklyPlans } from "./schema.ts";
import { insertApprovedUser, TEST_OWNER } from "./testing/test-owner.ts";

/**
 * RLS(행 단위 보안)를 정책 없이 켠 상태를 검사한다 (docs/stack.md 4.6).
 *
 * PGlite의 기본 계정은 superuser라서 RLS를 무조건 건너뛴다. 그 계정으로는 아무것도 증명되지 않는다.
 * 그래서 superuser가 아닌 계정 두 개를 만들어 쓴다.
 * - app_owner: 마이그레이션을 실행해 테이블의 소유자가 되는 계정. 서버의 접속 계정에 해당한다.
 * - outsider: 테이블 권한은 다 받았지만 소유자가 아닌 계정. Data API가 쓰는 계정에 해당한다.
 */
const client = new PGlite();
const db = drizzle(client, { schema });

const TABLES = [
  "account",
  "ai_usage",
  "app_state",
  "assistant_logs",
  "body_profiles",
  "consent_records",
  "conversation_turns",
  "conversations",
  "deleted_accounts",
  "deleted_weight_dates",
  "ingredient_coupang_products",
  "ingredients",
  "meal_ratings",
  "personal_data_erasures",
  "plan_items",
  "rate_limit",
  "recipe_idempotency_keys",
  "recipe_ingredients",
  "recipes",
  "remembered_meals",
  "session",
  "settings",
  "shopping_checks",
  "user",
  "verification",
  "weekly_plans",
  "weight_records",
];

beforeAll(async () => {
  await client.exec(`
    create role app_owner;
    grant all on schema public to app_owner;
    grant create on database postgres to app_owner;
    create role outsider;
  `);
  await client.exec("set role app_owner");
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  // 사용자별 표의 주인 (C 뒤 빈칸 금지)
  await insertApprovedUser(db, TEST_OWNER);
  await client.exec(`
    grant usage on schema public to outsider;
    grant all on all tables in schema public to outsider;
  `);
});

afterAll(async () => {
  await client.close();
});

describe("RLS: 마이그레이션이 모든 테이블에 켠다 (정책 없음)", () => {
  it("모든 테이블(SPEC 7장의 7개 + v2 meal_ratings, v3 표)에 RLS가 켜져 있다", async () => {
    const result = await db.execute<{ name: string; enabled: boolean }>(
      sql`select c.relname as name, c.relrowsecurity as enabled
          from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind = 'r' order by c.relname`,
    );

    expect(result.rows).toEqual(
      TABLES.map((name) => ({ name, enabled: true })),
    );
  });

  it("정책은 하나도 없다", async () => {
    const result = await db.execute(
      sql`select policyname from pg_policies where schemaname = 'public'`,
    );

    expect(result.rows).toEqual([]);
  });
});

describe("RLS를 켠 상태에서 테이블 소유 계정(서버)의 읽기·쓰기", () => {
  it("검사에 쓰는 계정은 superuser도 아니고 RLS 건너뛰기 권한도 없는 테이블 소유자다", async () => {
    const result = await db.execute(
      sql`select current_user as name, r.rolsuper as superuser, r.rolbypassrls as bypass_rls,
                 (select tableowner from pg_tables where schemaname = 'public' and tablename = 'ingredients') as owner
          from pg_roles r where r.rolname = current_user`,
    );

    expect(result.rows).toEqual([
      {
        name: "app_owner",
        superuser: false,
        bypass_rls: false,
        owner: "app_owner",
      },
    ]);
  });

  it("넣고, 읽고, 고치고, 지울 수 있다", async () => {
    const [inserted] = await db
      .insert(ingredients)
      .values({
        userId: TEST_OWNER,
        name: "소유자-재료",
        category: "protein",
        unit: "g",
        coupangQuery: "소유자-재료",
      })
      .returning();
    expect(inserted?.name).toBe("소유자-재료");

    await db
      .update(ingredients)
      .set({ coupangQuery: "고친 검색어" })
      .where(eq(ingredients.name, "소유자-재료"));
    const [read] = await db
      .select()
      .from(ingredients)
      .where(eq(ingredients.name, "소유자-재료"));
    expect(read?.coupangQuery).toBe("고친 검색어");

    await db.delete(ingredients).where(eq(ingredients.name, "소유자-재료"));
    expect(await db.select().from(ingredients)).toEqual([]);
  });

  it("묶음 트랜잭션: 중간에 실패하면 앞의 쓰기도 취소된다", async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx
          .insert(weeklyPlans)
          .values({ userId: TEST_OWNER, weekStart: "2026-11-30" });
        // 월요일이 아닌 주를 넣어 일부러 실패시킨다 (같은 주 두 번은 B3-09부터 주인이 없으면 실패하지 않는다).
        await tx
          .insert(weeklyPlans)
          .values({ userId: TEST_OWNER, weekStart: "2026-12-01" });
      }),
    ).rejects.toThrow();

    expect(await db.select().from(weeklyPlans)).toEqual([]);
  });
});

describe("RLS를 켠 상태에서 소유자가 아닌 계정", () => {
  it("테이블 권한을 다 받아도 한 줄도 읽지 못하고 넣지도 못한다", async () => {
    await db.insert(ingredients).values({
      userId: TEST_OWNER,
      name: "잠긴-재료",
      category: "protein",
      unit: "g",
      coupangQuery: "잠긴-재료",
    });

    await client.exec("set role outsider");
    try {
      const visible = await db.select().from(ingredients);
      expect(visible).toEqual([]);

      const insert = db.execute(
        sql`insert into ingredients (user_id, name, category, unit, coupang_query) values ('test-owner', '밖에서', 'protein', 'g', '밖에서')`,
      );
      await expect(insert).rejects.toMatchObject({
        cause: {
          message: expect.stringContaining("row-level security policy"),
        },
      });
    } finally {
      await client.exec("reset role");
      await client.exec("set role app_owner");
    }

    // 소유자에게는 그대로 보인다.
    expect(await db.select().from(ingredients)).toHaveLength(1);
  });
});
