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

/**
 * 마이그레이션 전부를 적용하는 테스트와 준비 단계의 공통 시간 한도 (v2 회고 4장).
 * 빈 PGlite에 마이그레이션 전부를 적용하는 데 혼자서는 1초 안팎이지만, 전체 테스트를 병렬로 돌리면
 * Vitest 기본 한도(테스트 5초)를 넘긴 적이 있다 (fd1b4a3). 마이그레이션이 늘어도 여유가 있게 20초로 둔다.
 * 테스트 본문(it)이나 beforeEach에서 DB를 새로 만들면 세 번째 인자로 넘긴다. beforeAll은 기본 한도가 10초다.
 */
export const MIGRATED_DATABASE_TIMEOUT_MS = 20_000;

export async function createTestDatabase() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return { client, db, close: () => client.close() };
}

export type TestDatabase = Awaited<ReturnType<typeof createTestDatabase>>;
