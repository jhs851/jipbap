import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createDatabaseMigratedUntil,
  tagBefore,
} from "../../db/testing/migrated-until.ts";
import { insertApprovedUser } from "../../db/testing/test-owner.ts";
import type { UserId } from "../../domain/account.ts";
import {
  checkReaderAccess,
  countOwnedRows,
  presentReaderTables,
  READER_ROLE,
  READER_TABLE_NAMES,
  readerCheckProblems,
  type SqlClient,
  setUpReaderRole,
} from "./reader-role.ts";

// api-v3 19.12 "순서": 운영에 0049(assistant_logs)가 아직 없을 때도 setup이 돌고, 0049가 들어온 뒤 한 번 더 돌리면 그 표도 읽는다.

const X = "before-x" as UserId;
const Y = "before-y" as UserId;

let test: Awaited<ReturnType<typeof createDatabaseMigratedUntil>>;
let client: SqlClient;

async function asReader<T>(run: () => Promise<T>): Promise<T> {
  await test.client.exec(`set role ${READER_ROLE}`);
  try {
    return await run();
  } finally {
    await test.client.exec("reset role");
  }
}

beforeAll(async () => {
  test = await createDatabaseMigratedUntil(tagBefore("_assistant_logs"));
  client = {
    query: async (text, params) =>
      (await test.client.query(text, params)) as {
        rows: Record<string, unknown>[];
      },
  };
  await insertApprovedUser(test.db, X);
  await insertApprovedUser(test.db, Y);
  for (const userId of [X, Y]) {
    await client.query(
      "insert into public.recipes (user_id, name, meal, main_protein, kcal, protein_g) values ($1, $2, 'lunch', 'chicken', 500, 30)",
      [userId, `${userId} 레시피`],
    );
  }
}, 60_000);

afterAll(async () => {
  await test.close();
});

describe("0049 전 DB", () => {
  it("있는 표에만 권한·정책을 두고, 확인도 통과한다", async () => {
    const present = await presentReaderTables(client);
    expect(present).toEqual(
      READER_TABLE_NAMES.filter((name) => name !== "assistant_logs"),
    );
    await setUpReaderRole(client, X, "a".repeat(43), present);
    const owned = await countOwnedRows(client, X, present);
    const check = await asReader(() => checkReaderAccess(client, present));
    expect(readerCheckProblems(check, present, owned)).toEqual([]);
    expect(check.visibleRows.get("recipes")).toBe(1);
  });

  it("0049가 들어오면 그 표는 setup을 다시 돌리기 전까지 못 읽고, 다시 돌리면 X 줄만 읽는다", async () => {
    await test.applyAll();
    await client.query(
      `insert into public.assistant_logs (user_id, path, entry, user_text, context, duration_ms, ai_calls, ai_usage_ids, prompt_ref)
       values ($1, 'sentence', 'first', 'X 문장', '{}', 1, 0, '{}', '{}'), ($2, 'sentence', 'first', 'Y 문장', '{}', 1, 0, '{}', '{}')`,
      [X, Y],
    );
    await expect(
      asReader(() => client.query("select 1 from public.assistant_logs")),
    ).rejects.toMatchObject({ code: "42501" });

    const present = await presentReaderTables(client);
    expect(present).toEqual(READER_TABLE_NAMES);
    await setUpReaderRole(client, X, "b".repeat(43), present);
    const rows = await asReader(
      async () =>
        (await client.query("select user_text from public.assistant_logs"))
          .rows,
    );
    expect(rows).toEqual([{ user_text: "X 문장" }]);
  });
});
