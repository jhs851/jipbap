import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { UserId } from "../domain/account.ts";
import type { Database } from "./database.ts";
import { authUsers } from "./schema.ts";
import { SEED_INGREDIENTS } from "./seed/ingredients.ts";
import { seedUserDefaults } from "./seed/seed-database.ts";
import { createDatabaseMigratedUntil } from "./testing/migrated-until.ts";
import { createTestDatabase } from "./testing/test-database.ts";
import { insertApprovedUser } from "./testing/test-owner.ts";

// B3-29 기본 품목 표시 (마이그레이션 ingredient_fixed_staple + seed_fixed_staple, Q-T3-4 B).
// 이미 있는 사용자(운영: 심바 계정, 다른 승인된 사용자, 신청자, 신청서 전 계정)의 재료를 옮긴 결과가
// 새로 승인되는 사용자의 시드(seedUserDefaults)와 같은지 본다 (tickets-v3 "계정 묶음 뒤의 사실" 2·4번).
// 옛 모양 DB에는 지금 스키마 객체로 재료를 넣을 수 없어(없는 칸까지 넣는다) SQL로 직접 넣는다.

const BEFORE = "0032_ingredient_unit_ml";
const TIMEOUT = 60_000;
const SIMBA = "simba" as UserId;
const OTHER = "other-approved" as UserId;

function rowsOf<Row>(result: unknown): Row[] {
  return (result as { rows: Row[] }).rows;
}

/** 옛 모양 DB에 그 사람의 시드 재료 23개와, 사용자가 레시피 폼으로 만든 재료 하나(단위 있음)를 넣는다. */
async function insertLegacyIngredients(
  db: Database,
  userId: UserId,
): Promise<void> {
  for (const item of SEED_INGREDIENTS) {
    await db.execute(
      sql`insert into ingredients (user_id, name, category, unit, is_staple, coupang_query) values (${userId}, ${item.name}, ${item.category}, ${item.unit}, ${item.isStaple}, ${item.coupangQuery ?? item.name})`,
    );
  }
  await db.execute(
    sql`insert into ingredients (user_id, name, category, unit, is_staple, coupang_query) values (${userId}, '참기름', 'veg_seasoning', 'g', true, '참기름')`,
  );
}

async function fixedByName(
  db: Database,
  userId: UserId,
): Promise<Record<string, { isStaple: boolean; isFixedStaple: boolean }>> {
  const rows = rowsOf<{
    name: string;
    is_staple: boolean;
    is_fixed_staple: boolean;
  }>(
    await db.execute(
      sql`select name, is_staple, is_fixed_staple from ingredients where user_id = ${userId} order by name`,
    ),
  );
  return Object.fromEntries(
    rows.map((row) => [
      row.name,
      { isStaple: row.is_staple, isFixedStaple: row.is_fixed_staple },
    ]),
  );
}

describe("B3-29 기본 품목 마이그레이션", () => {
  it(
    "이미 있는 사용자를 옮긴 결과가 새 사용자 시드와 같다: 단위 없는 5개만 기본 품목이고 상시 재고 그대로, 나머지는 아니다",
    async () => {
      const old = await createDatabaseMigratedUntil(BEFORE);
      for (const userId of [SIMBA, OTHER]) {
        await insertApprovedUser(old.db, userId);
        await insertLegacyIngredients(old.db, userId);
      }
      // 신청자와 신청서 전 계정은 재료가 없다 (승인 때 복사)
      await old.db.insert(authUsers).values([
        {
          id: "applicant",
          name: "신청자",
          email: "a@example.com",
          status: "pending",
          appliedAt: new Date(),
          age14ConfirmedAt: new Date(),
          termsAgreedVersion: "test",
          termsAgreedAt: new Date(),
        },
        {
          id: "incomplete",
          name: "신청서 전",
          email: "i@example.com",
          status: "incomplete",
        },
      ]);

      await old.applyAll();

      const fresh = await createTestDatabase();
      const NEW = "new-user" as UserId;
      await insertApprovedUser(fresh.db, NEW);
      await seedUserDefaults(fresh.db, NEW);
      const seeded = await fixedByName(fresh.db, NEW);
      expect(
        Object.entries(seeded)
          .filter(([, value]) => value.isFixedStaple)
          .map(([name]) => name)
          .sort(),
      ).toEqual(["고추장", "김치", "다진마늘", "소금·후추", "올리브유"].sort());

      for (const userId of [SIMBA, OTHER]) {
        const migrated = await fixedByName(old.db, userId);
        const { 참기름: userMade, ...seedPart } = migrated;
        expect(seedPart, userId).toEqual(seeded);
        expect(userMade, userId).toEqual({
          isStaple: true,
          isFixedStaple: false,
        });
      }
      const others = rowsOf<{ n: number }>(
        await old.db.execute(
          sql`select count(*)::int as n from ingredients where user_id in ('applicant', 'incomplete')`,
        ),
      );
      expect(others[0]?.n).toBe(0);

      // 다시 실행해도 같다 (seed_fixed_staple의 문을 한 번 더)
      const once = await fixedByName(old.db, SIMBA);
      await old.db.execute(
        sql`update ingredients set is_fixed_staple = true where unit is null and is_fixed_staple = false`,
      );
      expect(await fixedByName(old.db, SIMBA)).toEqual(once);
      await old.close();
      await fresh.close();
    },
    TIMEOUT,
  );

  it(
    "기본 품목은 상시 재고에서 뺄 수 없다 (DB 검사), 사용자가 만든 분량 없는 재료는 뺄 수 있다",
    async () => {
      const db = await createTestDatabase();
      const NEW = "new-user" as UserId;
      await insertApprovedUser(db.db, NEW);
      await seedUserDefaults(db.db, NEW);

      await expect(
        db.db.execute(
          sql`update ingredients set is_staple = false where user_id = ${NEW} and name = '김치'`,
        ),
      ).rejects.toThrow();
      await db.db.execute(
        sql`insert into ingredients (user_id, name, category, unit, is_staple, coupang_query) values (${NEW}, '맛술', 'veg_seasoning', null, false, '맛술')`,
      );
      await db.close();
    },
    TIMEOUT,
  );
});
