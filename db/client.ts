/**
 * Drizzle로 DB에 접속한다.
 *
 * - 앱(data/의 함수)은 getDb()를 쓴다. 트랜잭션 모드 풀러(DATABASE_URL)에 연결 1개짜리 풀로 붙는다.
 *   이 풀만 Vercel의 attachDatabasePool에 넘긴다 (createAppPool).
 * - 스크립트(마이그레이션, 시드, 확인)는 connect()로 따로 열고 끝나면 close()로 닫는다.
 *
 * 트랜잭션 모드 풀러에서는 이름 붙은 prepared statement를 쓸 수 없다.
 * 그래서 Drizzle의 `.prepare()`는 이 프로젝트에서 쓰지 않는다 (docs/stack.md 3.5).
 */
import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { type ConnectionEnvName, createPgPool } from "./pg-pool.ts";
import * as schema from "./schema.ts";

export type AppDatabase = NodePgDatabase<typeof schema>;

export function connect(
  envName: ConnectionEnvName,
  options: { max: number } = { max: 1 },
): { db: AppDatabase; close: () => Promise<void> } {
  const pool = createPgPool(envName, options);
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}

/**
 * 앱이 쓰는 연결 풀을 만들고 Vercel의 attachDatabasePool에 넘긴다 (docs/stack.md 3.5).
 *
 * Vercel 함수는 응답을 보낸 뒤 잠들었다가 다시 깨어난다. 잠들 때 놀고 있는 연결이 끊기지 않고 남으면
 * 풀러 쪽 접속 수가 쌓인다. attachDatabasePool은 연결이 풀로 돌아올 때마다 함수를 풀의 쉬는 시간
 * (idleTimeoutMillis, pg 기본값 10초)만큼 더 살려 두어, 풀이 놀고 있는 연결을 스스로 닫게 한다.
 *
 * Vercel 밖(로컬 개발 서버, E2E, 테스트)에서는 기다리지 않는다. 패키지가 VERCEL_URL과 VERCEL_REGION이
 * 둘 다 있을 때만 기다린다 (node_modules/@vercel/functions/db-connections/index.js). 질의는 그대로 돈다.
 * 스크립트(connect)의 풀은 넘기지 않는다. 스크립트는 끝날 때 close()로 직접 닫는다.
 */
export function createAppPool(): Pool {
  const pool = createPgPool("DATABASE_URL", { max: 1 });
  attachDatabasePool(pool);
  return pool;
}

let appDb: AppDatabase | undefined;

/**
 * 앱이 쓰는 DB. 처음 부를 때 한 번만 만든다 (import만으로는 접속하지 않는다).
 *
 * 연결이 1개라서 `db.transaction(async (tx) => ...)` 안에서는 반드시 tx로만 질의한다.
 * 그 안에서 바깥의 db로 질의하면 하나뿐인 연결을 서로 기다리다 멈춘다.
 */
export function getDb(): AppDatabase {
  appDb ??= drizzle(createAppPool(), { schema });
  return appDb;
}
