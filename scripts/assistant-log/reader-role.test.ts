import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { aiUsage, assistantLogs } from "../../db/schema.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../../db/testing/test-database.ts";
import {
  copyRecipesToUser,
  insertApprovedUser,
  seedTestOwner,
} from "../../db/testing/test-owner.ts";
import type { UserId } from "../../domain/account.ts";
import { parseDownloadArgs } from "./args.ts";
import { formatAssistantLogFile } from "./format.ts";
import { readDownloadedLogs } from "./read-logs.ts";
import {
  checkReaderAccess,
  countOwnedRows,
  foreignPolicies,
  presentReaderTables,
  READER_ROLE,
  READER_TABLE_NAMES,
  readerCheckProblems,
  readerRoleStatements,
  type SqlClient,
  setUpReaderRole,
} from "./reader-role.ts";

// B3-79 1번: 두 계정이 있는 DB에서 읽기 전용 역할은 정한 한 사람의 기록과 사용량만 읽는다 (조회의 사람 조건 없이도 DB가 막음).
// api-v3 19.12: 식단 조사 표(레시피·재료·설정·식단·평가·기억한 일정)도 그 사람 줄만, 그 밖의 표는 못 읽고, 쓰기·표 만들기는 막힌다.
// 실제 Supabase 풀러 접속은 개발 DB로 따로 확인했다(보고). 문장은 모두 지어낸 것이다(★24).

const X = "reader-x" as UserId;
const Y = "reader-y" as UserId;
const PASSWORD = "a".repeat(43);

let test: TestDatabase;
let client: SqlClient;
let usageX: number;
let usageY: number;

async function asReader<T>(run: () => Promise<T>): Promise<T> {
  await test.client.exec(`set role ${READER_ROLE}`);
  try {
    return await run();
  } finally {
    await test.client.exec("reset role");
  }
}

/** 한 사람의 식단 하나(점심 칸 하나, 그 칸 평가 하나)와 기억한 일정 하나를 넣는다. */
async function insertPlanRows(
  sql: SqlClient,
  userId: string,
  weekStart: string,
): Promise<void> {
  const [recipe] = (
    await sql.query(
      "select id from public.recipes where user_id = $1 and meal in ('lunch', 'both') order by id limit 1",
      [userId],
    )
  ).rows;
  const [plan] = (
    await sql.query(
      "insert into public.weekly_plans (user_id, week_start) values ($1, $2) returning id",
      [userId, weekStart],
    )
  ).rows;
  await sql.query(
    "insert into public.plan_items (plan_id, date, slot, recipe_id, kind) values ($1, $2, 'lunch', $3, 'recipe')",
    [plan?.id, weekStart, recipe?.id],
  );
  await sql.query(
    "insert into public.meal_ratings (plan_id, date, slot, recipe_id, rating) values ($1, $2, 'lunch', $3, 'again')",
    [plan?.id, weekStart, recipe?.id],
  );
  await sql.query(
    "insert into public.remembered_meals (user_id, date, slot, week_start, kind) values ($1, ($2::date + 7), 'dinner', ($2::date + 7), 'eat_out')",
    [userId, weekStart],
  );
}

beforeAll(async () => {
  test = await createTestDatabase();
  client = {
    query: async (text, params) =>
      (await test.client.query(text, params)) as {
        rows: Record<string, unknown>[];
      },
  };
  // X는 시드(재료·레시피·설정), Y는 X의 재료·레시피를 복사해 같은 모양을 가진다
  await seedTestOwner(test.db, X);
  await insertApprovedUser(test.db, Y);
  await copyRecipesToUser(test.db, X, Y, "-y");
  await insertPlanRows(client, X, "2027-01-04");
  await insertPlanRows(client, Y, "2027-01-04");
  await insertPlanRows(client, Y, "2027-01-11");
  const usage = (userId: UserId) => ({
    userId,
    kind: "assistant" as const,
    model: "claude-test",
    inputTokens: 100,
    outputTokens: 10,
    approxUsd: 0.0001,
  });
  [{ id: usageX }, { id: usageY }] = (await test.db
    .insert(aiUsage)
    .values([usage(X), usage(Y)])
    .returning({ id: aiUsage.id })) as [{ id: number }, { id: number }];
  const log = (
    userId: UserId,
    text: string,
    createdAt: string,
    ids: number[],
  ) => ({
    userId,
    createdAt: new Date(createdAt),
    path: "sentence" as const,
    entry: "first" as const,
    userText: text,
    context: {},
    durationMs: 1000,
    aiCalls: ids.length,
    aiUsageIds: ids,
    promptRef: {},
  });
  await test.db.insert(assistantLogs).values([
    // 2027-01-05 00:00 한국 바로 전 (기간 밖)
    log(X, "X 기간 전", "2027-01-04T14:59:59.000Z", []),
    log(X, "X 첫날 0시", "2027-01-04T15:00:00.000Z", [usageX]),
    log(Y, "Y 같은 날", "2027-01-05T03:00:00.000Z", [usageY]),
    // Y의 사용량 줄 번호를 X 줄에 넣어도 읽히지 않는다
    log(X, "X 끝날 밤", "2027-01-11T14:59:59.000Z", [usageY]),
    log(X, "X 기간 뒤", "2027-01-11T15:00:00.000Z", []),
  ]);
  await setUpReaderRole(client, X, PASSWORD);
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

describe("읽기 전용 역할", () => {
  it("사람 조건 없이 읽어도 X의 줄과 사용량만 보인다", async () => {
    const { logs, usages } = await asReader(async () => ({
      logs: (
        await client.query(
          "select user_text from public.assistant_logs order by id",
        )
      ).rows,
      usages: (await client.query("select id from public.ai_usage")).rows,
    }));
    expect(logs.map((row) => row.user_text)).toEqual([
      "X 기간 전",
      "X 첫날 0시",
      "X 끝날 밤",
      "X 기간 뒤",
    ]);
    expect(usages.map((row) => row.id)).toEqual([usageX]);
  });

  it("식단 조사 표마다 사람 조건 없이 읽어도 X의 줄만 보인다 (관리자 쪽에서 센 X의 줄 수와 같다)", async () => {
    expect(await presentReaderTables(client)).toEqual(READER_TABLE_NAMES);
    const owned = await countOwnedRows(client, X, READER_TABLE_NAMES);
    const check = await asReader(() => checkReaderAccess(client));
    for (const name of READER_TABLE_NAMES) {
      const counts = owned.get(name);
      // 두 사람 모두 줄이 있는 표에서만 "다른 사람 줄이 안 보임"이 의미가 있다
      expect(counts?.owned, name).toBeGreaterThan(0);
      expect(counts?.total, name).toBeGreaterThan(counts?.owned ?? 0);
      expect(check.visibleRows.get(name), name).toBe(counts?.owned);
    }
    const owners = await asReader(
      async () =>
        (
          await client.query(
            `select distinct r.user_id from public.recipe_ingredients ri join public.recipes r on r.id = ri.recipe_id
             union select distinct w.user_id from public.plan_items pi join public.weekly_plans w on w.id = pi.plan_id
             union select distinct w.user_id from public.meal_ratings m join public.weekly_plans w on w.id = m.plan_id
             union select user_id from public.settings union select user_id from public.ingredients
             union select user_id from public.remembered_meals`,
          )
        ).rows,
    );
    expect(owners).toEqual([{ user_id: X }]);
  });

  it("다른 표 읽기, 쓰기, 표 만들기는 막혀 있다 (읽기 전용을 풀어도)", async () => {
    const owned = await countOwnedRows(client, X, READER_TABLE_NAMES);
    const check = await asReader(() => checkReaderAccess(client));
    expect([...check.selectableTables].sort()).toEqual(
      [...READER_TABLE_NAMES].sort(),
    );
    expect(check.writableTables).toEqual([]);
    expect(check.sensitiveDenied).toBe(true);
    expect(check.writeDenied).toBe(true);
    expect(check.ddlDenied).toBe(true);
    expect(check.restrictedRole).toBe(true);
    expect(readerCheckProblems(check, READER_TABLE_NAMES, owned)).toEqual([]);
  });

  it("넣지 않은 표(계정·세션·동의·몸 정보·몸무게·대화·장보기 등)는 모두 읽기가 거절된다", async () => {
    const { rows } = await client.query(
      "select tablename from pg_tables where schemaname = 'public' order by tablename",
    );
    const others = rows
      .map((row) => String(row.tablename))
      .filter((name) => !READER_TABLE_NAMES.includes(name));
    expect(others).toEqual(
      expect.arrayContaining([
        "user",
        "session",
        "account",
        "verification",
        "consent_records",
        "body_profiles",
        "weight_records",
        "conversations",
        "conversation_turns",
        "shopping_checks",
        "app_state",
      ]),
    );
    for (const name of others) {
      await expect(
        asReader(() => client.query(`select 1 from public."${name}" limit 1`)),
        name,
      ).rejects.toMatchObject({ code: "42501" });
    }
  });

  it("넣기·고치기·지우기는 읽기 전용을 풀어도 권한으로 막힌다", async () => {
    for (const statement of [
      "insert into public.settings (user_id, daily_kcal, daily_protein_g, cheat_weekday, cheat_slot) values ('reader-y', 1, 1, 'sat', 'dinner')",
      "update public.recipes set name = name",
      "delete from public.plan_items",
      "truncate public.meal_ratings",
    ]) {
      await expect(
        asReader(async () => {
          await client.query("begin");
          try {
            await client.query("set transaction read write");
            await client.query(statement);
          } finally {
            await client.query("rollback");
          }
        }),
        statement,
      ).rejects.toMatchObject({ code: "42501" });
    }
  });

  it("그 표들에 이 역할도 받는 다른 정책이 있으면 아무것도 바꾸지 않고 멈춘다", async () => {
    await client.query(
      "create policy everyone_reads on public.recipes for select to public using (true)",
    );
    try {
      expect(await foreignPolicies(client, READER_TABLE_NAMES)).toEqual([
        "recipes.everyone_reads",
      ]);
      await expect(setUpReaderRole(client, Y, "d".repeat(43))).rejects.toThrow(
        "다른 정책",
      );
    } finally {
      await client.query("drop policy everyone_reads on public.recipes");
    }
    const visible = await asReader(
      async () =>
        (await client.query("select distinct user_id from public.recipes"))
          .rows,
    );
    expect(visible).toEqual([{ user_id: X }]);
  });

  it("내려받기 조회: 기간 안 X의 줄만, 남긴 순서로, 자기 사용량만 붙는다", async () => {
    const args = parseDownloadArgs([
      "--from",
      "2027-01-05",
      "--to",
      "2027-01-11",
    ]);
    const logs = await asReader(() =>
      readDownloadedLogs(client, {
        userId: X,
        start: args.start,
        end: args.end,
      }),
    );
    expect(logs.map((log) => log.userText)).toEqual([
      "X 첫날 0시",
      "X 끝날 밤",
    ]);
    expect(logs[0]?.usages.map((usage) => usage.id)).toEqual([usageX]);
    expect(logs[1]?.aiUsageIds).toEqual([usageY]);
    expect(logs[1]?.usages).toEqual([]);
    const text = formatAssistantLogFile({
      from: args.from,
      to: args.to,
      account: "x@example.com",
      target: "development",
      downloadedAt: new Date("2027-01-12T00:00:00.000Z"),
      logs,
    });
    expect(text).toContain("- 기록 줄: 2개");
    expect(text).not.toContain("Y 같은 날");
  });

  it("조회에 Y 번호를 넣어도 DB가 막아 0줄이다", async () => {
    const args = parseDownloadArgs([
      "--from",
      "2027-01-05",
      "--to",
      "2027-01-11",
    ]);
    const logs = await asReader(() =>
      readDownloadedLogs(client, {
        userId: Y,
        start: args.start,
        end: args.end,
      }),
    );
    expect(logs).toEqual([]);
  });

  it("다시 돌리면 정책이 새 사람으로 바뀐다 (역할은 하나)", async () => {
    await setUpReaderRole(client, Y, "b".repeat(43));
    const rows = await asReader(
      async () =>
        (await client.query("select user_text from public.assistant_logs"))
          .rows,
    );
    expect(rows.map((row) => row.user_text)).toEqual(["Y 같은 날"]);
    const roles = await client.query(
      "select count(*)::int as n from pg_roles where rolname = $1",
      [READER_ROLE],
    );
    expect(roles.rows[0]?.n).toBe(1);
    await setUpReaderRole(client, X, PASSWORD);
  });

  it("실패하면 모두 되돌린다", async () => {
    await expect(
      setUpReaderRole(
        {
          query: async (text, params) => {
            if (text.startsWith("create policy")) {
              throw new Error("boom");
            }
            return client.query(text, params);
          },
        },
        Y,
        "c".repeat(43),
      ),
    ).rejects.toThrow("boom");
    const rows = await asReader(
      async () =>
        (
          await client.query(
            "select count(*)::int as n from public.assistant_logs",
          )
        ).rows,
    );
    expect(rows[0]?.n).toBe(4);
  });
});

describe("readerRoleStatements", () => {
  it("따옴표가 든 번호나 짧은 비밀번호는 SQL을 만들지 않는다", () => {
    expect(() => readerRoleStatements("x' or '1'='1", PASSWORD)).toThrow(
      "사용자 번호",
    );
    expect(() => readerRoleStatements(X, "short")).toThrow("비밀번호");
  });

  it("정한 표에만 SELECT를 주고, RLS를 건너뛰지 못하게 한다", () => {
    const statements = readerRoleStatements(X, PASSWORD).join("\n");
    expect(statements).toContain("nobypassrls");
    expect(statements).toContain("default_transaction_read_only = on");
    expect(statements.match(/grant select on public\.\w+/g)).toEqual(
      READER_TABLE_NAMES.map((name) => `grant select on public.${name}`),
    );
    expect(statements).not.toMatch(/grant (insert|update|delete|all)/);
  });

  it("자식 표는 부모 표의 주인으로 거른다", () => {
    const statements = readerRoleStatements(X, PASSWORD);
    expect(
      statements.find(
        (s) =>
          s.startsWith("create policy") && s.includes("public.plan_items "),
      ),
    ).toContain(
      "exists (select 1 from public.weekly_plans p where p.id = plan_items.plan_id and p.user_id = 'reader-x')",
    );
  });

  it("없는 표는 건너뛴다. 부모 없이 자식만 있으면 멈춘다", () => {
    const present = READER_TABLE_NAMES.filter(
      (name) => name !== "assistant_logs",
    );
    const statements = readerRoleStatements(X, PASSWORD, present).join("\n");
    expect(statements).not.toContain("assistant_logs");
    expect(() => readerRoleStatements(X, PASSWORD, ["plan_items"])).toThrow(
      "부모 weekly_plans",
    );
  });
});
