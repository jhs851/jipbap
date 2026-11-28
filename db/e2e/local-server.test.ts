import { PGlite } from "@electric-sql/pglite";
import { count } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { drizzle as drizzleLite } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MIGRATIONS_FOLDER } from "../migrations-folder.ts";
import * as schema from "../schema.ts";
import { seedDatabase } from "../seed/seed-database.ts";
import { insertWeekPlan } from "../testing/insert-week-plan.ts";
import { type LocalE2eServer, startLocalE2eServer } from "./local-server.ts";
import { LOCAL_E2E_HOST } from "./local-target.ts";
import { createE2eMarker } from "./marker.ts";
import { resetDatabase } from "./reset-database.ts";

// E2E용 로컬 DB 서버: 앱이 쓰는 것과 같은 드라이버(pg)와 Drizzle로 붙어 읽고 쓸 수 있는지 본다.
// 테스트끼리 겹치지 않게 빈 포트를 받아 띄운다 (포트 0). 실제 E2E는 정해 둔 포트를 쓴다.

const DAY = [
  "제육볶음 + 밥",
  "셰이크 2스쿱 + 바나나",
  "연어 구이 + 밥",
] as const;
const WEEK = {
  weekStart: "2026-11-30",
  days: {
    mon: DAY,
    tue: DAY,
    wed: DAY,
    thu: DAY,
    fri: DAY,
    sat: DAY,
    sun: DAY,
  },
};

let lite: PGlite;
let server: LocalE2eServer;
const pools: Pool[] = [];

function connect() {
  const pool = new Pool({
    host: LOCAL_E2E_HOST,
    port: server.port,
    user: "e2e",
    database: "postgres",
    max: 1,
    ssl: false,
  });
  pools.push(pool);
  return drizzle(pool, { schema });
}

beforeAll(async () => {
  lite = new PGlite();
  const direct = drizzleLite(lite, { schema });
  await createE2eMarker(direct);
  await migrate(direct, { migrationsFolder: MIGRATIONS_FOLDER });
  await seedDatabase(direct);
  server = await startLocalE2eServer(lite, 0);
});

afterAll(async () => {
  await Promise.all(pools.map((pool) => pool.end()));
  await server.close();
  await lite.close();
});

describe("E2E용 로컬 DB 서버", () => {
  it("pg와 Drizzle로 접속해 시드를 읽는다", async () => {
    const db = connect();
    const [row] = await db.select({ value: count() }).from(schema.recipes);
    expect(row?.value).toBe(19);
    const [first] = await db.select().from(schema.recipes).limit(1);
    expect(first).toMatchObject({ id: 1, name: "소고기 등심 + 밥", kcal: 720 });
  });

  it("한 연결이 쓴 것을 다른 연결이 읽는다 (앱 서버와 테스트의 준비 함수가 같은 DB를 본다)", async () => {
    const app = connect();
    const helper = connect();

    await insertWeekPlan(helper, WEEK);

    const plans = await app.select().from(schema.weeklyPlans);
    const items = await app.select().from(schema.planItems);
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({
      weekStart: "2026-11-30",
      status: "draft",
    });
    expect(items).toHaveLength(21);
  });

  it("트랜잭션을 쥔 연결이 끝날 때까지 다른 연결은 기다리고, 끝난 뒤의 값을 읽는다", async () => {
    const a = connect();
    const b = connect();
    const order: string[] = [];

    const writing = a.transaction(async (tx) => {
      await tx.update(schema.settings).set({ dailyKcal: 2000 });
      order.push("a: 고침");
      await new Promise((resolve) => setTimeout(resolve, 150));
      order.push("a: 끝");
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    const reading = b
      .select()
      .from(schema.settings)
      .then((rows) => order.push(`b: ${rows[0]?.dailyKcal}`));
    await Promise.all([writing, reading]);

    expect(order).toEqual(["a: 고침", "a: 끝", "b: 2000"]);
  });

  it("트랜잭션 안에서 오류가 나면 취소되고, 그 뒤에도 다른 연결이 쓸 수 있다", async () => {
    const a = connect();
    const b = connect();
    await b.update(schema.settings).set({ dailyKcal: 1800 });

    await expect(
      a.transaction(async (tx) => {
        await tx.update(schema.settings).set({ dailyKcal: 2500 });
        throw new Error("취소");
      }),
    ).rejects.toThrow("취소");

    const [row] = await b.select().from(schema.settings);
    expect(row?.dailyKcal).toBe(1800);
  });

  it("트랜잭션을 쥔 채 연결이 끊겨도 취소되고 세션이 풀린다", async () => {
    const pool = new Pool({
      host: LOCAL_E2E_HOST,
      port: server.port,
      user: "e2e",
      database: "postgres",
      ssl: false,
    });
    pool.on("error", () => {});
    const client = await pool.connect();
    await client.query("begin");
    await client.query("update settings set daily_kcal = 3000");
    client.release(true); // 커밋하지 않고 소켓을 끊는다
    await pool.end();

    const [row] = await connect().select().from(schema.settings);
    expect(row?.dailyKcal).toBe(1800);
  });

  it("초기화하면 다른 연결에서도 시드 직후 상태로 보인다", async () => {
    const app = connect();
    const helper = connect();
    await insertWeekPlan(helper, WEEK);

    await resetDatabase(helper);

    expect(await app.select().from(schema.weeklyPlans)).toHaveLength(0);
    const [row] = await app.select({ value: count() }).from(schema.recipes);
    expect(row?.value).toBe(19);
  });

  it("TLS를 요구하는 연결은 받지 않는다 (이 서버는 TLS를 하지 않는다)", async () => {
    const pool = new Pool({
      host: LOCAL_E2E_HOST,
      port: server.port,
      user: "e2e",
      database: "postgres",
      ssl: { rejectUnauthorized: true },
    });
    pool.on("error", () => {});
    await expect(pool.query("select 1")).rejects.toThrow(
      "The server does not support SSL connections",
    );
    await pool.end();
  });
});
