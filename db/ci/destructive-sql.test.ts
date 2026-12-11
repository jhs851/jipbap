import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MIGRATIONS_FOLDER } from "../migrations-folder.ts";
import {
  findDestructiveStatements,
  splitStatements,
} from "./destructive-sql.ts";

// docs/ops-automation-design.md 4.1: 자동 마이그레이션 전에 데이터를 지우거나 바꿀 수 있는 문장을 경고한다 (멈추지 않음).

/**
 * 사람이 검토하고 받아들인 파괴적 문장 (파일 → 허용한 종류). 리더십·심바가 고른 것만 적는다 (2026-12-01 심바 A안).
 * 여기 없는 파일이나 종류가 나오면 아래 테스트가 실패한다. 새 항목은 그 마이그레이션 커밋에서 더한다(이 폴더는 deny라 심바 허락 필요).
 * - 0021 (B3-11): settings 키를 user_id로(id 칸 지움), remembered_meals·recipe_idempotency_keys 기본 키에 user_id → SET NOT NULL, DROP COLUMN
 * - 0022 (B3-08 C): 사용자별 표 여섯의 user_id not null (빈칸이 있으면 실패) → SET NOT NULL
 * - 0025 (B3-13): AI 잠금 실패 기록 표(ai_unlock_failures)를 지움 → DROP TABLE (2026-12-01 심바 허락)
 * - 0045 (B3-53): 확장 토큰 표(extension_tokens)를 지움 → DROP TABLE (2026-12-11 심바 허락)
 */
const REVIEWED_DESTRUCTIVE: Readonly<Record<string, readonly string[]>> = {
  "0021_owner_keys.sql": ["SET NOT NULL", "DROP COLUMN"],
  "0022_multi_user_c.sql": ["SET NOT NULL"],
  "0025_drop_ai_unlock_failures.sql": ["DROP TABLE"],
  "0045_drop_extension_tokens.sql": ["DROP TABLE"],
};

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

  it("마이그레이션 파일에는 검토한 목록(파일 → 허용한 종류) 밖의 걸리는 문장이 없다", () => {
    const files = readdirSync(MIGRATIONS_FOLDER).filter((name) =>
      name.endsWith(".sql"),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const allowed = REVIEWED_DESTRUCTIVE[file] ?? [];
      const unexpected = kinds(
        readFileSync(join(MIGRATIONS_FOLDER, file), "utf8"),
      ).filter((kind) => !allowed.includes(kind));
      expect(unexpected, file).toEqual([]);
    }
  });

  it("검토한 목록의 파일은 이미 있거나 아직 만들기 전(마지막 파일보다 뒤 번호)이다", () => {
    const files = readdirSync(MIGRATIONS_FOLDER).filter((name) =>
      name.endsWith(".sql"),
    );
    const last = [...files].sort().at(-1) ?? "";
    for (const file of Object.keys(REVIEWED_DESTRUCTIVE)) {
      expect(files.includes(file) || file > last, file).toBe(true);
    }
  });
});
