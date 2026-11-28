/**
 * Drizzle로 DB에 접속한다.
 *
 * - 앱(data/의 함수)은 getDb()를 쓴다. 트랜잭션 모드 풀러(DATABASE_URL)에 연결 1개짜리 풀로 붙는다.
 * - 스크립트(마이그레이션, 시드, 확인)는 connect()로 따로 열고 끝나면 close()로 닫는다.
 *
 * 트랜잭션 모드 풀러에서는 이름 붙은 prepared statement를 쓸 수 없다.
 * 그래서 Drizzle의 `.prepare()`는 이 프로젝트에서 쓰지 않는다 (docs/stack.md 3.5).
 */
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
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

let appDb: AppDatabase | undefined;

/**
 * 앱이 쓰는 DB. 처음 부를 때 한 번만 만든다 (import만으로는 접속하지 않는다).
 *
 * 연결이 1개라서 `db.transaction(async (tx) => ...)` 안에서는 반드시 tx로만 질의한다.
 * 그 안에서 바깥의 db로 질의하면 하나뿐인 연결을 서로 기다리다 멈춘다.
 */
export function getDb(): AppDatabase {
  appDb ??= connect("DATABASE_URL", { max: 1 }).db;
  return appDb;
}
