/**
 * "이 DB는 E2E 테스트용이라 통째로 비워도 된다"는 표시를 DB 안에 둔다 (B-21 5번).
 *
 * 주소만 보고는 그 DB가 테스트용인지 알 수 없다. 변수에 다른 프로젝트의 주소를 잘못 붙여 넣을 수 있다.
 * 그래서 허용 목록 방식으로 막는다. 초기화는 이 표시가 있는 DB에서만 돌고,
 * 표시는 준비 명령(pnpm e2e:db:setup)이 "테이블이 하나도 없는 빈 DB"에만 만든다.
 * 이미 테이블이 있는 DB(개발용, 운영용)는 표시를 얻을 길이 없어서 초기화 대상이 될 수 없다.
 *
 * 표시는 public 밖의 e2e 스키마에 둔다. 마이그레이션 파일에 넣지 않는다 (넣으면 모든 DB에 생긴다).
 * 초기화는 public의 테이블만 비우므로 표시는 남는다.
 */
import { sql } from "drizzle-orm";
import type { Database } from "../database.ts";

export class NotE2eDatabaseError extends Error {
  override name = "NotE2eDatabaseError";
}

type Row = Record<string, unknown>;

async function firstRow(db: Database, query: ReturnType<typeof sql>) {
  const result = (await db.execute(query)) as unknown as { rows: Row[] };
  return result.rows[0];
}

export async function hasE2eMarker(db: Database): Promise<boolean> {
  const table = await firstRow(
    db,
    sql`select to_regclass('e2e.reset_marker') is not null as found`,
  );
  if (table?.found !== true) return false;
  const row = await firstRow(
    db,
    sql`select count(*)::int as count from e2e.reset_marker`,
  );
  return row?.count === 1;
}

/** 앱의 테이블과 마이그레이션 기록이 하나도 없는 DB인지. 새로 만든 Supabase 프로젝트가 이 상태다. */
export async function isEmptyDatabase(db: Database): Promise<boolean> {
  const row = await firstRow(
    db,
    sql`select
      (select count(*)::int from information_schema.tables
        where table_schema = 'public' and table_type = 'BASE TABLE') as tables,
      to_regclass('drizzle.__drizzle_migrations') is not null as migrated`,
  );
  return row?.tables === 0 && row?.migrated === false;
}

/**
 * 표시를 만든다. 빈 DB가 아니면 만들지 않고 오류를 던진다.
 * 이미 표시가 있으면 아무것도 하지 않는다.
 */
export async function createE2eMarker(db: Database): Promise<void> {
  if (await hasE2eMarker(db)) return;
  if (!(await isEmptyDatabase(db))) {
    throw new NotE2eDatabaseError(
      "이 DB에는 이미 테이블이 있어서 E2E 테스트용으로 표시할 수 없습니다. 아무것도 바꾸지 않았습니다. " +
        "E2E_DATABASE_URL_SESSION이 새로 만든 E2E 전용 Supabase 프로젝트의 주소인지 확인해 주세요.",
    );
  }
  await db.transaction(async (tx) => {
    await tx.execute(sql`create schema e2e`);
    await tx.execute(sql`
      create table e2e.reset_marker (
        id integer primary key default 1 check (id = 1),
        note text not null,
        created_at timestamptz not null default now()
      )`);
    await tx.execute(
      sql`alter table e2e.reset_marker enable row level security`,
    );
    await tx.execute(sql`
      insert into e2e.reset_marker (note)
      values ('E2E 테스트용 DB. pnpm e2e:db:reset이 public의 모든 테이블을 비운다.')`);
  });
}

/** 표시가 없으면 오류를 던진다. 초기화의 첫 줄에서 부른다. */
export async function assertE2eMarker(db: Database): Promise<void> {
  if (await hasE2eMarker(db)) return;
  throw new NotE2eDatabaseError(
    "이 DB에는 E2E 테스트용 표시가 없어서 초기화를 거부합니다. 아무것도 지우지 않았습니다. " +
      "E2E 전용 프로젝트를 새로 만들었다면 pnpm e2e:db:setup을 먼저 한 번 실행해 주세요. " +
      "개발용이나 운영용 DB의 주소를 넣었다면 E2E_DATABASE_URL_SESSION을 고쳐 주세요.",
  );
}
