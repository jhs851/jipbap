import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { UserId } from "../domain/account.ts";
import { COUPANG_PRODUCT_NAME_MAX_LENGTH } from "../domain/coupang-product.ts";
import { expectRejectedBy } from "./testing/expect-rejected.ts";
import {
  createDatabaseMigratedUntil,
  tagBefore,
} from "./testing/migrated-until.ts";
import { insertApprovedUser } from "./testing/test-owner.ts";

// 묶음 라 B3-55 마이그레이션 ingredient_coupang_products_product_name (docs/api-v3.md 12.5).
// 지금 저장돼 있는 상품 줄은 이름이 null로 남고 지어 채우지 않는지(A-1, B3-55 3번), 그 뒤 DB가 이름의 길이를 지키는지 본다.
// 옛 모양 DB에는 지금 스키마 객체로 넣을 수 없어 SQL로 직접 넣는다.

const TIMEOUT = 60_000;
const OWNER = "b3-55-owner" as UserId;

function rowsOf<Row>(result: unknown): Row[] {
  return (result as { rows: Row[] }).rows;
}

describe("마이그레이션 ingredient_coupang_products_product_name (B3-55)", () => {
  it(
    "기존 상품 줄은 주소·1개의 양 그대로 이름 null이고, 그 뒤로는 1~상한 글자 이름만 받는다",
    async () => {
      const old = await createDatabaseMigratedUntil(
        tagBefore("_ingredient_coupang_products_product_name"),
      );
      try {
        await insertApprovedUser(old.db, OWNER);
        const [ingredient] = rowsOf<{ id: number }>(
          await old.db.execute(
            sql`insert into ingredients (user_id, name, category, unit, coupang_query)
              values (${OWNER}, '소고기 안심', 'protein', 'g', '소고기 안심') returning id`,
          ),
        );
        const id = ingredient?.id ?? 0;
        await old.db.execute(
          sql`insert into ingredient_coupang_products (ingredient_id, url, unit_amount)
            values (${id}, 'https://www.coupang.com/vp/products/1?itemId=2', 200)`,
        );

        await old.applyAll();

        const rows = rowsOf<{
          url: string;
          unit_amount: string;
          product_name: string | null;
        }>(
          await old.db.execute(
            sql`select url, unit_amount, product_name from ingredient_coupang_products`,
          ),
        );
        expect(rows).toEqual([
          {
            url: "https://www.coupang.com/vp/products/1?itemId=2",
            unit_amount: "200.00",
            product_name: null,
          },
        ]);

        await expectRejectedBy(
          old.db.execute(
            sql`update ingredient_coupang_products set product_name = ''`,
          ),
          "ingredient_coupang_products_product_name_check",
        );
        await expectRejectedBy(
          old.db.execute(
            sql`update ingredient_coupang_products set product_name = ${"가".repeat(COUPANG_PRODUCT_NAME_MAX_LENGTH + 1)}`,
          ),
          "ingredient_coupang_products_product_name_check",
        );
        await old.db.execute(
          sql`update ingredient_coupang_products set product_name = ${"가".repeat(COUPANG_PRODUCT_NAME_MAX_LENGTH)}`,
        );
      } finally {
        await old.close();
      }
    },
    TIMEOUT,
  );
});
