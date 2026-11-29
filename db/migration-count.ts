/**
 * 지금까지 적용한 마이그레이션 수. `pnpm db:migrate`와 운영용 DB 준비(`pnpm db:prod:setup`)가 결과를 알려 줄 때 쓴다.
 * 기록 표(drizzle.__drizzle_migrations)가 아직 없으면 0이다.
 */
import { sql } from "drizzle-orm";
import type { AppDatabase } from "./client.ts";

export async function countAppliedMigrations(db: AppDatabase): Promise<number> {
  const exists = await db.execute<{ found: boolean }>(
    sql`select to_regclass('drizzle.__drizzle_migrations') is not null as found`,
  );
  if (exists.rows[0]?.found !== true) {
    return 0;
  }
  const count = await db.execute<{ count: number }>(
    sql`select count(*)::int as count from drizzle.__drizzle_migrations`,
  );
  return count.rows[0]?.count ?? 0;
}
