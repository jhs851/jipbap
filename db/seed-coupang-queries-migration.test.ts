import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MIGRATIONS_FOLDER } from "./migrations-folder.ts";
import { ingredients } from "./schema.ts";
import {
  createTestDatabase,
  MIGRATED_DATABASE_TIMEOUT_MS,
  type TestDatabase,
} from "./testing/test-database.ts";
import { seedTestOwner } from "./testing/test-owner.ts";

// 데이터 마이그레이션 0001_seed_coupang_queries.sql (B-03 5번의 검색어 변경, 2026-11-28 심바 결정).
// 이미 시드가 들어간 DB에서 대구와 현미밥의 검색어를 바꾸는 파일이다.
// 메모리 DB는 빈 상태에서 마이그레이션을 전부 적용하므로 그때는 바뀌는 줄이 없다.
// 그래서 "예전 시드가 들어 있던 DB"를 만들어 놓고 파일의 SQL을 다시 실행해 본다.

const STATEMENTS = readFileSync(
  resolve(MIGRATIONS_FOLDER, "0001_seed_coupang_queries.sql"),
  "utf8",
)
  .split("--> statement-breakpoint")
  .map((statement) => statement.trim());

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
  await seedTestOwner(test.db);
});

afterAll(async () => {
  await test.close();
});

async function runMigration() {
  for (const statement of STATEMENTS) {
    await test.db.execute(sql.raw(statement));
  }
}

async function setQuery(name: string, coupangQuery: string) {
  await test.db
    .update(ingredients)
    .set({ coupangQuery })
    .where(eq(ingredients.name, name));
}

async function queries() {
  const rows = await test.db
    .select({ name: ingredients.name, coupangQuery: ingredients.coupangQuery })
    .from(ingredients);
  return Object.fromEntries(rows.map((row) => [row.name, row.coupangQuery]));
}

describe("마이그레이션 0001: 시드 쿠팡 검색어 변경", () => {
  it("예전 시드 값(재료 이름과 같은 검색어)이 들어 있던 줄을 새 검색어로 바꾼다", async () => {
    await setQuery("대구(또는 광어)", "대구(또는 광어)");
    await setQuery("현미밥", "현미밥");

    await runMigration();

    const after = await queries();
    expect(after["대구(또는 광어)"]).toBe("대구");
    expect(after.현미밥).toBe("즉석 현미밥");
  });

  it("다른 재료의 검색어와 재료 이름은 바뀌지 않는다", async () => {
    await setQuery("대구(또는 광어)", "대구(또는 광어)");
    await setQuery("현미밥", "현미밥");
    const before = await queries();

    await runMigration();

    const after = await queries();
    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
    expect(after.목살).toBe("돼지 목살 구이용");
    const changed = Object.keys(after).filter(
      (name) => after[name] !== before[name],
    );
    expect(changed.sort()).toEqual(["대구(또는 광어)", "현미밥"].sort());
  });

  it("앱에서 이미 다른 검색어로 고친 줄은 건드리지 않는다", async () => {
    await setQuery("대구(또는 광어)", "광어 필렛");
    await setQuery("현미밥", "오뚜기 현미밥");

    await runMigration();

    const after = await queries();
    expect(after["대구(또는 광어)"]).toBe("광어 필렛");
    expect(after.현미밥).toBe("오뚜기 현미밥");
  });

  it("여러 번 실행해도 결과가 같다", async () => {
    await setQuery("대구(또는 광어)", "대구(또는 광어)");
    await setQuery("현미밥", "현미밥");

    await runMigration();
    await runMigration();

    const after = await queries();
    expect(after["대구(또는 광어)"]).toBe("대구");
    expect(after.현미밥).toBe("즉석 현미밥");
  });

  it(
    "빈 DB에 마이그레이션을 전부 적용한 뒤 시드를 넣으면 새 검색어가 들어간다 (운영용 프로젝트를 새로 만들 때의 순서)",
    async () => {
      const fresh = await createTestDatabase();
      try {
        await seedTestOwner(fresh.db);
        const rows = await fresh.db
          .select({
            name: ingredients.name,
            coupangQuery: ingredients.coupangQuery,
          })
          .from(ingredients);
        const byName = Object.fromEntries(
          rows.map((row) => [row.name, row.coupangQuery]),
        );
        expect(byName["대구(또는 광어)"]).toBe("대구");
        expect(byName.현미밥).toBe("즉석 현미밥");
      } finally {
        await fresh.close();
      }
    },
    MIGRATED_DATABASE_TIMEOUT_MS,
  );
});
