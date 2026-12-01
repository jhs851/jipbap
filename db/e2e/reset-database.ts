/**
 * E2E 테스트용 DB를 시드 직후 상태로 되돌린다 (B-21 4번).
 * public의 모든 테이블을 비우고 번호(id)를 1부터 다시 시작하게 한 뒤 시드를 넣는다.
 * 재료 23개, 레시피 19개, 설정 기본값이 있고 식단은 0개인 상태가 된다. 서버 상태(app_state)는 전환 전 모드다. 레시피 id는 시드 순서대로 1~19다.
 *
 * E2E용 표시가 없는 DB에서는 아무것도 지우지 않고 오류를 던진다 (db/e2e/marker.ts).
 * 비우기와 시드는 트랜잭션 하나다. 중간에 실패하면 초기화 전 상태로 남는다.
 */
import { getTableName, is, sql } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import type { Database } from "../database.ts";
import * as schema from "../schema.ts";
import { type SeedResult, seedDatabase } from "../seed/seed-database.ts";
import { assertE2eMarker } from "./marker.ts";

/** db/schema.ts에 정의된 테이블 전부. 테이블이 늘어도 여기를 고칠 필요가 없다. */
export function listAppTableNames(): string[] {
  return Object.values(schema as Record<string, unknown>).flatMap((value) =>
    is(value, PgTable) ? [getTableName(value)] : [],
  );
}

export async function resetDatabase(db: Database): Promise<SeedResult> {
  await assertE2eMarker(db);
  const tables = sql.join(
    listAppTableNames().map((name) => sql`public.${sql.identifier(name)}`),
    sql`, `,
  );
  return db.transaction(async (tx) => {
    // 트랜잭션 안에서 한 번 더 본다. 표시를 확인한 뒤 비우기까지 사이에 다른 일이 끼어들 틈을 없앤다.
    await assertE2eMarker(tx);
    await tx.execute(sql`truncate table ${tables} restart identity cascade`);
    // 서버 상태 한 줄은 마이그레이션이 넣는 줄이라 시드에 없다. 마이그레이션 직후처럼 "전환 전 모드"로 다시 넣는다 (B3-02).
    await tx.insert(schema.appState).values({ id: 1, multiUserSince: null });
    return seedDatabase(tx);
  });
}
