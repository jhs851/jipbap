import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MIGRATIONS_FOLDER } from "../migrations-folder.ts";
import {
  findDestructiveStatements,
  splitStatements,
} from "./destructive-sql.ts";

// docs/ops-automation-design.md 4.1: 자동 마이그레이션 전에 데이터를 지우거나 바꿀 수 있는 문장을 경고한다 (멈추지 않음).

const kinds = (sql: string) =>
  findDestructiveStatements(sql).map((finding) => finding.kind);

describe("파괴적 SQL 찾기", () => {
  it.each([
    ['DROP TABLE "old_things";', "DROP TABLE"],
    ['ALTER TABLE "recipes" DROP COLUMN "memo";', "DROP COLUMN"],
    ["DROP SCHEMA archive CASCADE;", "DROP SCHEMA"],
    ['DROP TYPE "public"."slot";', "DROP TYPE"],
    ['TRUNCATE "shopping_checks";', "TRUNCATE"],
    ['DELETE FROM "plan_items" WHERE "id" = 1;', "DELETE FROM"],
    [
      'ALTER TABLE "recipes" ALTER COLUMN "kcal" SET DATA TYPE numeric;',
      "열 타입 변경",
    ],
    ['ALTER TABLE "recipes" ALTER COLUMN "kcal" TYPE integer;', "열 타입 변경"],
    [
      'ALTER TABLE "recipes" ALTER COLUMN "steps" SET NOT NULL;',
      "SET NOT NULL",
    ],
    ['ALTER TABLE "recipes" RENAME COLUMN "memo" TO "note";', "RENAME"],
    ['UPDATE "settings" SET "daily_kcal" = 1800;', "WHERE 없는 UPDATE"],
  ])("%s → %s", (sql, kind) => {
    expect(kinds(sql)).toContain(kind);
  });

  it("더하기만 하는 문장과 WHERE가 있는 UPDATE, 외래 키의 ON DELETE는 걸리지 않는다", () => {
    expect(
      kinds(`CREATE TABLE "a" ("id" serial PRIMARY KEY);--> statement-breakpoint
ALTER TABLE "a" ADD COLUMN "b" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "c" ADD CONSTRAINT "c_a_fk" FOREIGN KEY ("a_id") REFERENCES "a"("id") ON DELETE cascade;--> statement-breakpoint
UPDATE "ingredients" SET "coupang_query" = '대구' WHERE "name" = '대구(또는 광어)';`),
    ).toEqual([]);
  });

  it("주석 안의 글자는 보지 않는다", () => {
    expect(kinds("-- DROP TABLE x\n/* TRUNCATE y */\nSELECT 1;")).toEqual([]);
  });

  it("drizzle의 statement-breakpoint와 ;로 문장을 나눈다", () => {
    expect(
      splitStatements(
        "CREATE TABLE a();--> statement-breakpoint\nSELECT 1; SELECT 2;",
      ),
    ).toEqual(["CREATE TABLE a()", "SELECT 1", "SELECT 2"]);
  });

  it("지금까지의 마이그레이션 파일에는 걸리는 문장이 없다 (설계 1장의 사실)", () => {
    const files = readdirSync(MIGRATIONS_FOLDER).filter((name) =>
      name.endsWith(".sql"),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(
        kinds(readFileSync(join(MIGRATIONS_FOLDER, file), "utf8")),
        file,
      ).toEqual([]);
    }
  });
});
