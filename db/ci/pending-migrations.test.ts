import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MIGRATIONS_FOLDER } from "../migrations-folder.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
} from "../testing/test-database.ts";
import { pendingEntries, readJournal } from "./pending-migrations.ts";

// docs/ops-automation-design.md 4.1: plan 단계가 "이번에 적용할 마이그레이션"을 drizzle과 같은 기준으로 고른다.

const journal = readJournal(MIGRATIONS_FOLDER);

describe("이번에 적용할 마이그레이션", () => {
  it("저널의 항목마다 SQL 파일이 있다", () => {
    const files = new Set(readdirSync(MIGRATIONS_FOLDER));
    for (const entry of journal) {
      expect(files.has(`${entry.tag}.sql`), entry.tag).toBe(true);
    }
  });

  it("아무것도 적용하지 않은 DB는 전부가 대상이다", () => {
    expect(pendingEntries(journal, null)).toEqual(journal);
  });

  it("마지막으로 적용한 것보다 뒤만 대상이다", () => {
    const third = journal[2];
    if (third === undefined)
      throw new Error("마이그레이션이 셋 이상 있어야 한다");
    expect(pendingEntries(journal, third.when).map((e) => e.tag)).toEqual(
      journal.slice(3).map((e) => e.tag),
    );
  });

  it(
    "전부 적용한 DB의 기록(drizzle.__drizzle_migrations)으로 보면 대상이 없다",
    async () => {
      const test = await createTestDatabase();
      try {
        const result = await test.client.query<{ created_at: string }>(
          "select max(created_at)::text as created_at from drizzle.__drizzle_migrations",
        );
        const last = Number(result.rows[0]?.created_at);
        expect(pendingEntries(journal, last)).toEqual([]);
      } finally {
        await test.close();
      }
    },
    MIGRATED_DATABASE_TIMEOUT_MS,
  );
});
