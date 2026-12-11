import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { aiUsage, assistantLogs } from "../../db/schema.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "../../db/testing/test-database.ts";
import { insertApprovedUser } from "../../db/testing/test-owner.ts";
import type { UserId } from "../../domain/account.ts";
import { parseDownloadArgs } from "./args.ts";
import { formatAssistantLogFile } from "./format.ts";
import { readDownloadedLogs } from "./read-logs.ts";
import {
  checkReaderAccess,
  READER_ROLE,
  readerRoleStatements,
  type SqlClient,
  setUpReaderRole,
} from "./reader-role.ts";

// B3-79 1번: 두 계정이 있는 DB에서 읽기 전용 역할은 정한 한 사람의 기록과 사용량만 읽는다 (조회의 사람 조건 없이도 DB가 막음).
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

beforeAll(async () => {
  test = await createTestDatabase();
  client = {
    query: async (text, params) =>
      (await test.client.query(text, params)) as {
        rows: Record<string, unknown>[];
      },
  };
  await insertApprovedUser(test.db, X);
  await insertApprovedUser(test.db, Y);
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

  it("다른 표 읽기와 쓰기는 막혀 있다", async () => {
    const check = await asReader(() => checkReaderAccess(client));
    expect(check).toEqual({
      visibleLogs: 4,
      otherTablesDenied: true,
      writeDenied: true,
      restrictedRole: true,
    });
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

  it("두 표에만 SELECT를 주고, RLS를 건너뛰지 못하게 한다", () => {
    const statements = readerRoleStatements(X, PASSWORD).join("\n");
    expect(statements).toContain("nobypassrls");
    expect(statements).toContain("default_transaction_read_only = on");
    expect(statements.match(/grant select on public\.\w+/g)).toEqual([
      "grant select on public.assistant_logs",
      "grant select on public.ai_usage",
    ]);
  });
});
