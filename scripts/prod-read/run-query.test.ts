import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
import { READER_ROLE, setUpReaderRole } from "../assistant-log/reader-role.ts";
import { type ReadClient, runReadOnlyQuery } from "./run-query.ts";

// api-v3 19.12: prod-read의 조회 한 번. 읽기 전용 역할로, X의 줄만 보이고, SELECT 아닌 문은 DB에 보내지 않는다.

const X = "read-x" as UserId;
const Y = "read-y" as UserId;

let test: TestDatabase;
let sent: string[];
let client: ReadClient;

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
  await seedTestOwner(test.db, X);
  await insertApprovedUser(test.db, Y);
  await copyRecipesToUser(test.db, X, Y, "-y");
  const query = async (text: string, params?: unknown[]) =>
    (await test.client.query(text, params)) as {
      rows: Record<string, unknown>[];
    };
  await setUpReaderRole({ query }, X, "a".repeat(43));
  client = {
    query: async (text, params) => {
      sent.push(text);
      return query(text, params);
    },
    runSingle: async (sql) => {
      sent.push(sql);
      // PGlite의 query는 확장 프로토콜이라 문 하나만 받는다 (pg의 queryMode "extended"와 같음)
      const result = await test.client.query<unknown[]>(sql, [], {
        rowMode: "array",
      });
      return {
        fields: result.fields.map((field) => field.name),
        rows: result.rows,
      };
    },
  };
}, MIGRATED_DATABASE_TIMEOUT_MS);

afterAll(async () => {
  await test.close();
});

describe("runReadOnlyQuery", () => {
  it("읽기 전용 트랜잭션에서 돌리고 되돌린다. X의 레시피만 보인다", async () => {
    sent = [];
    const result = await asReader(() =>
      runReadOnlyQuery(
        client,
        "select user_id, count(*)::int as n from recipes group by user_id;",
      ),
    );
    expect(result.fields).toEqual(["user_id", "n"]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.[0]).toBe(X);
    expect(sent[0]).toBe("begin read only");
    expect(sent[1]).toContain("statement_timeout");
    expect(sent.at(-1)).toBe("rollback");
  });

  it("조건에 Y 번호를 넣어도 0줄이다", async () => {
    const result = await asReader(() =>
      runReadOnlyQuery(
        client,
        `select r.name, ri.amount from recipes r join recipe_ingredients ri on ri.recipe_id = r.id where r.user_id = '${Y}'`,
      ),
    );
    expect(result.rows).toEqual([]);
  });

  it("SELECT 아닌 문은 DB에 보내지 않는다", async () => {
    sent = [];
    await expect(
      asReader(() => runReadOnlyQuery(client, "delete from recipes")),
    ).rejects.toThrow("DB에 보내지 않았습니다");
    await expect(
      asReader(() =>
        runReadOnlyQuery(
          client,
          "with d as (delete from recipes returning id) select * from d",
        ),
      ),
    ).rejects.toThrow("DB에 보내지 않았습니다");
    expect(sent).toEqual([]);
  });

  it("민감한 표는 SELECT여도 DB가 거절한다", async () => {
    for (const sql of [
      'select * from "user"',
      "select * from body_profiles",
      "select * from weight_records",
      "select * from consent_records",
      "select * from session",
    ]) {
      await expect(
        asReader(() => runReadOnlyQuery(client, sql)),
        sql,
      ).rejects.toMatchObject({ code: "42501" });
    }
  });
});
