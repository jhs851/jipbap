import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MIGRATIONS_FOLDER } from "./migrations-folder.ts";
import { settings } from "./schema.ts";
import { seedUserDefaults } from "./seed/seed-database.ts";
import { SEED_DISLIKED_INGREDIENTS } from "./seed/settings.ts";
import {
  createTestDatabase,
  type TestDatabase,
} from "./testing/test-database.ts";
import { insertApprovedUser, TEST_OWNER } from "./testing/test-owner.ts";

// 마이그레이션 0002_disliked_ingredients.sql (B2-12 1번의 "데이터 반영").
// 개발용·운영용 DB는 이미 설정 줄이 있다. 그 상태에서 칸을 더하면 빈 문장이 되고, 3번 문이 SPEC 3장의 문장을 넣는다.
// 메모리 DB는 빈 상태에서 마이그레이션을 전부 적용하므로 "0001까지 적용하고 시드를 넣은 DB"를 직접 만들어 본다.

function statementsOf(file: string): string[] {
  return readFileSync(resolve(MIGRATIONS_FOLDER, file), "utf8")
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
}

const MIGRATION = statementsOf("0002_disliked_ingredients.sql");

let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
  await insertApprovedUser(test.db, TEST_OWNER);
});

afterAll(async () => {
  await test.close();
});

async function dislikedText(): Promise<string | undefined> {
  const [row] = await test.db
    .select({ text: settings.dislikedIngredients })
    .from(settings)
    .where(eq(settings.userId, TEST_OWNER));
  return row?.text;
}

describe("마이그레이션 0002: 싫어하는 재료 문장", () => {
  it("빈 DB에 마이그레이션을 전부 적용한 뒤 시드를 넣으면 SPEC 3장의 문장이 들어간다 (운영용 프로젝트를 새로 만들 때의 순서)", async () => {
    await seedUserDefaults(test.db, TEST_OWNER);

    expect(await dislikedText()).toBe(SEED_DISLIKED_INGREDIENTS);
  });

  it("이미 설정 줄이 있는 DB(개발용·운영용과 같은 상태)에 적용하면 빈 문장이 SPEC 3장의 문장이 된다", async () => {
    // 0002 전의 상태로 되돌린다: 칸을 지우고 다시 0002의 문을 차례로 실행한다.
    await test.db.execute(
      sql.raw(
        'ALTER TABLE "settings" DROP CONSTRAINT "settings_disliked_ingredients_length_check"',
      ),
    );
    await test.db.execute(
      sql.raw('ALTER TABLE "settings" DROP COLUMN "disliked_ingredients"'),
    );

    for (const statement of MIGRATION) {
      await test.db.execute(sql.raw(statement));
    }

    expect(await dislikedText()).toBe(SEED_DISLIKED_INGREDIENTS);
  });

  it("3번 문은 빈 문장인 줄만 바꾼다: 심바가 고친 문장은 다시 실행해도 그대로다", async () => {
    await test.db
      .update(settings)
      .set({ dislikedIngredients: "오이, 가지" })
      .where(eq(settings.userId, TEST_OWNER));

    await test.db.execute(sql.raw(MIGRATION[2] ?? ""));

    expect(await dislikedText()).toBe("오이, 가지");
  });

  it("DB도 500자를 넘는 문장을 받지 않는다 (domain/disliked-ingredients.ts와 같은 상한)", async () => {
    await expect(
      test.db
        .update(settings)
        .set({ dislikedIngredients: "가".repeat(501) })
        .where(eq(settings.userId, TEST_OWNER)),
    ).rejects.toThrow();
  });
});
