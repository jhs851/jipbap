/**
 * "스키마가 붙은 Drizzle DB"의 공통 타입.
 * 실제 접속(pg, db/client.ts)과 테스트용 메모리 DB(PGlite, db/testing/)가 둘 다 이 타입에 맞는다.
 * 시드와 data/ 함수는 이 타입을 받아서, 어느 쪽 DB로도 돌릴 수 있다.
 */
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type * as schema from "./schema.ts";

export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;
