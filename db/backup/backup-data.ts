/**
 * 데이터 백업과 복원 (B-20, docs/decisions.md 2026-11-30 "B-20 데이터 백업"). 우리 앱의 표만 다룬다.
 *
 * pg_dump가 없어도 되게 Postgres 자체의 JSON 변환을 쓴다 (새 의존성 없음).
 * - 내보내기: 표마다 `json_agg(행)::text`를 그대로 파일에 쓴다. 숫자·날짜·배열·참거짓을 Postgres가 글자로 바꾸므로 JS를 거치며
 *   값이 바뀌지 않는다. 같은 순간의 DB를 보도록 읽기 전용·repeatable read 트랜잭션 하나에서 읽는다.
 * - 복원: 표를 비우고(truncate … restart identity) `json_populate_recordset`으로 같은 행을 넣는다. id도 그대로 넣고
 *   (overriding system value) 자동 번호를 가장 큰 id 뒤로 맞춘다. 한 트랜잭션이라 중간에 실패하면 아무것도 바뀌지 않는다.
 * - 백업에는 그때 적용된 마이그레이션 수와 마지막 마이그레이션의 해시를 적는다. 복원할 DB의 것과 다르면 복원하지 않는다
 *   (칸이 다른 DB에 넣지 않는다). 먼저 `pnpm db:migrate`(또는 운영은 db:prod:setup)로 맞춘다.
 * - 파일: 폴더 하나에 manifest.json과 표마다 <표>.json. 폴더는 0700, 파일은 0600 (식단·설정이 들어 있다. 비밀 값은 없다).
 */
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import type { Database } from "../database.ts";

/** 백업 형식의 판. 바뀌면 복원이 알아본다. */
export const BACKUP_FORMAT = 1;

/**
 * 백업·복원하는 표. 넣는 순서(참조되는 표가 먼저)다. db/schema.ts의 표가 늘면 여기에도 더한다 (테스트가 알린다).
 * ai_unlock_failures(AI 잠금 틀린 시도 기록)도 넣는다: 복원 뒤에도 10분 제한이 이어지게.
 * v3 계정 표(B3-01)도 모두 넣는다: 계정·로그인 수단(비밀번호 해시)은 데이터이고, 세션을 넣어 복원 뒤에도 로그인이 이어지게 한다.
 * 백업은 암호화해 둔다 (운영 자동화 설계). user가 다른 계정 표보다 먼저다.
 * app_state(전환 전/뒤 모드, B3-02)도 넣는다: 복원 뒤에도 모드가 그대로다.
 * consent_records(AI 동의 기록, B3-13)도 넣는다: 누가 언제 어느 버전에 동의했는지가 복원 뒤에도 남게.
 * ai_usage(AI 호출 기록, B3-14)도 넣는다: 복원 뒤에도 이번 달 사용량·비용 경보가 이어지게.
 */
export const BACKUP_TABLES = [
  "user",
  "session",
  "account",
  "verification",
  "rate_limit",
  "consent_records",
  "ai_usage",
  "settings",
  "ingredients",
  "recipes",
  "recipe_ingredients",
  "weekly_plans",
  "plan_items",
  "shopping_checks",
  "meal_ratings",
  "remembered_meals",
  "ingredient_coupang_products",
  "recipe_idempotency_keys",
  "ai_unlock_failures",
  "app_state",
] as const;

export type BackupManifest = {
  format: number;
  /** 만든 시각 (ISO, UTC). */
  createdAt: string;
  /** 어느 DB인지 사람이 알아보는 이름 (dev, prod). 접속 주소는 적지 않는다. */
  source: string;
  migrations: { applied: number; lastHash: string | null };
  /**
   * 표마다 행 수. 복원 뒤 같은지 본다. 백업한 표만 들어 있다: BACKUP_TABLES 가운데 그 DB에 아직 없는 표
   * (새 마이그레이션 전의 DB, 예: 마이그레이션 A 직전의 운영 백업에는 계정 표가 없다)는 빠진다.
   */
  rowCounts: Record<string, number>;
};

export type Backup = {
  manifest: BackupManifest;
  /** 표마다 Postgres가 만든 JSON 배열 글자 그대로. */
  tables: Record<string, string>;
};

/** execute의 결과에서 행을 꺼낸다. pg와 PGlite 결과가 둘 다 rows를 갖는다 (공통 Database 타입은 결과 모양을 모른다). */
function rowsOf<Row>(result: unknown): Row[] {
  const rows = (result as { rows?: unknown }).rows;
  if (!Array.isArray(rows)) throw new Error("질의 결과에 rows가 없다");
  return rows as Row[];
}

async function migrationState(
  db: Database,
): Promise<BackupManifest["migrations"]> {
  const exists = rowsOf<{ found: boolean }>(
    await db.execute(
      sql`select to_regclass('drizzle.__drizzle_migrations') is not null as found`,
    ),
  );
  if (exists[0]?.found !== true) return { applied: 0, lastHash: null };
  const rows = rowsOf<{ applied: number; last_hash: string | null }>(
    await db.execute(
      sql`select count(*)::int as applied,
            (select hash from drizzle.__drizzle_migrations order by created_at desc, id desc limit 1) as last_hash
          from drizzle.__drizzle_migrations`,
    ),
  );
  return {
    applied: rows[0]?.applied ?? 0,
    lastHash: rows[0]?.last_hash ?? null,
  };
}

function table(name: string) {
  return sql`public.${sql.identifier(name)}`;
}

/**
 * BACKUP_TABLES 가운데 지금 DB에 있는 표 (넣는 순서 그대로).
 * 자동화는 새 커밋의 코드로 "마이그레이션 전" DB를 백업하므로, 이번에 새로 생길 표는 아직 없다 (B3-06에서 발견).
 */
async function existingBackupTables(db: Database): Promise<string[]> {
  const present = new Set(
    rowsOf<{ name: string }>(
      await db.execute(
        sql`select table_name as name from information_schema.tables
            where table_schema = 'public' and table_type = 'BASE TABLE'`,
      ),
    ).map((row) => row.name),
  );
  return BACKUP_TABLES.filter((name) => present.has(name));
}

/** 지금 DB의 우리 표를 모두 읽는다. 쓰지 않는다. */
export async function exportBackup(
  db: Database,
  source: string,
  now: Date = new Date(),
): Promise<Backup> {
  return db.transaction(
    async (tx) => {
      const tables: Record<string, string> = {};
      const rowCounts: Record<string, number> = {};
      for (const name of await existingBackupTables(tx)) {
        const result = rowsOf<{ rows: string }>(
          await tx.execute(
            sql`select coalesce(json_agg(t), '[]'::json)::text as rows from ${table(name)} t`,
          ),
        );
        const text = result[0]?.rows ?? "[]";
        tables[name] = text;
        rowCounts[name] = (JSON.parse(text) as unknown[]).length;
      }
      return {
        manifest: {
          format: BACKUP_FORMAT,
          createdAt: now.toISOString(),
          source,
          migrations: await migrationState(tx),
          rowCounts,
        },
        tables,
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/** 백업을 놓을 폴더: JIPBAP_BACKUP_DIR(없으면 ~/jipbap-backups) 아래 <이름>-<한국 시각>. 저장소 밖이다. */
export function defaultBackupFolder(
  source: string,
  now: Date = new Date(),
  env: Record<string, string | undefined> = process.env,
): string {
  const base =
    env.JIPBAP_BACKUP_DIR?.trim() || join(homedir(), "jipbap-backups");
  const stamp = now
    .toLocaleString("sv-SE", { timeZone: "Asia/Seoul" })
    .replace(" ", "_")
    .replaceAll(":", "");
  return join(base, `${source}-${stamp}`);
}

export function writeBackup(folder: string, backup: Backup): void {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  chmodSync(folder, 0o700);
  for (const [name, text] of Object.entries(backup.tables)) {
    writeFileSync(join(folder, `${name}.json`), text, { mode: 0o600 });
  }
  writeFileSync(
    join(folder, "manifest.json"),
    `${JSON.stringify(backup.manifest, null, 2)}\n`,
    { mode: 0o600 },
  );
}

export function readBackup(folder: string): Backup {
  const manifest = JSON.parse(
    readFileSync(join(folder, "manifest.json"), "utf8"),
  ) as BackupManifest;
  if (manifest.format !== BACKUP_FORMAT) {
    throw new Error(`모르는 백업 형식입니다: ${manifest.format}`);
  }
  const tables: Record<string, string> = {};
  for (const name of BACKUP_TABLES.filter((n) => n in manifest.rowCounts)) {
    tables[name] = readFileSync(join(folder, `${name}.json`), "utf8");
    const rows = JSON.parse(tables[name]) as unknown[];
    if (rows.length !== manifest.rowCounts[name]) {
      throw new Error(
        `백업 파일이 manifest와 다릅니다: ${name} ${rows.length}행 (manifest ${manifest.rowCounts[name]}행)`,
      );
    }
  }
  return { manifest, tables };
}

export type RestoreResult = { rowCounts: Record<string, number> };

/**
 * 백업으로 DB의 우리 표를 통째로 바꾼다. 표를 비우고 백업의 행을 그대로 넣는다 (지금 있는 데이터는 사라진다).
 * 마이그레이션 상태가 백업과 다르면 아무것도 바꾸지 않고 오류를 던진다. 한 트랜잭션이다.
 */
export async function restoreBackup(
  db: Database,
  backup: Backup,
): Promise<RestoreResult> {
  const current = await migrationState(db);
  const expected = backup.manifest.migrations;
  if (
    current.applied !== expected.applied ||
    current.lastHash !== expected.lastHash
  ) {
    throw new Error(
      `마이그레이션 상태가 백업과 다릅니다 (백업 ${expected.applied}개, 이 DB ${current.applied}개). 먼저 마이그레이션을 맞추세요. 아무것도 바꾸지 않았습니다.`,
    );
  }
  return db.transaction(async (tx) => {
    // 마이그레이션 상태가 같으므로 지금 DB의 표와 백업한 표가 같아야 한다
    const names = await existingBackupTables(tx);
    const missing = names.filter((name) => backup.tables[name] === undefined);
    if (missing.length > 0) {
      throw new Error(
        `백업에 없는 표가 있습니다: ${missing.join(", ")}. 아무것도 바꾸지 않았습니다.`,
      );
    }
    const all = sql.join(
      names.map((name) => table(name)),
      sql`, `,
    );
    await tx.execute(sql`truncate table ${all} restart identity cascade`);
    for (const name of names) {
      await tx.execute(
        sql`insert into ${table(name)} overriding system value
            select * from json_populate_recordset(null::${table(name)}, ${backup.tables[name]}::json)`,
      );
      // 자동 번호(identity) 칸은 가장 큰 값 뒤에서 이어지게 한다
      const identity = rowsOf<{ column_name: string }>(
        await tx.execute(
          sql`select column_name from information_schema.columns
              where table_schema = 'public' and table_name = ${name} and is_identity = 'YES'`,
        ),
      );
      for (const { column_name: column } of identity) {
        await tx.execute(
          sql`select setval(pg_get_serial_sequence(${`public.${name}`}, ${column}),
                coalesce((select max(${sql.identifier(column)}) from ${table(name)}), 1),
                (select max(${sql.identifier(column)}) from ${table(name)}) is not null)`,
        );
      }
    }
    const rowCounts: Record<string, number> = {};
    for (const name of names) {
      const result = rowsOf<{ count: number }>(
        await tx.execute(
          sql`select count(*)::int as count from ${table(name)}`,
        ),
      );
      rowCounts[name] = result[0]?.count ?? 0;
      if (rowCounts[name] !== backup.manifest.rowCounts[name]) {
        throw new Error(
          `복원한 행 수가 다릅니다: ${name} ${rowCounts[name]}행 (백업 ${backup.manifest.rowCounts[name]}행). 되돌렸습니다.`,
        );
      }
    }
    return { rowCounts };
  });
}
