/**
 * 테스트용 메모리 DB. PGlite(Node 안에서 도는 Postgres)를 띄우고
 * 운영과 같은 마이그레이션 파일(db/migrations/)을 적용해 돌려준다.
 * 네트워크와 Supabase 없이 돈다. 테스트 파일에서만 쓴다.
 */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { MIGRATIONS_FOLDER } from "../migrations-folder.ts";
import * as schema from "../schema.ts";

export async function createTestDatabase() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return { client, db, close: () => client.close() };
}

export type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>;
