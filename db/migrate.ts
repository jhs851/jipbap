/**
 * 마이그레이션 적용. `pnpm db:migrate`로 실행한다.
 *
 * db/migrations/의 SQL 파일 가운데 아직 적용하지 않은 것을 순서대로 DB에 적용한다.
 * 어디까지 적용했는지는 DB의 drizzle.__drizzle_migrations 표에 기록된다.
 * 여러 번 실행해도 된다. 새로 적용할 것이 없으면 아무것도 바꾸지 않는다.
 *
 * 세션 모드 풀러(DATABASE_URL_SESSION)로 접속한다.
 */
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { type AppDatabase, connect } from "./client.ts";
import { MIGRATIONS_FOLDER } from "./migrations-folder.ts";
import { runScript } from "./run-script.ts";

async function countApplied(db: AppDatabase): Promise<number> {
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

await runScript("마이그레이션", async () => {
  const { db, close } = connect("DATABASE_URL_SESSION");
  try {
    const before = await countApplied(db);
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    const after = await countApplied(db);
    console.log(
      `[성공] 마이그레이션: 새로 적용 ${after - before}개, 지금까지 적용 ${after}개`,
    );
  } finally {
    await close();
  }
});
