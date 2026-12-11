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
 * v3 계정 표(B3-01)도 모두 넣는다: 계정·로그인 수단(비밀번호 해시)은 데이터이고, 세션을 넣어 복원 뒤에도 로그인이 이어지게 한다.
 * 백업은 암호화해 둔다 (운영 자동화 설계). user가 다른 계정 표보다 먼저다.
 * app_state(전환 전/뒤 모드, B3-02)도 넣는다: 복원 뒤에도 모드가 그대로다.
 * consent_records(AI 동의 기록, B3-13)도 넣는다: 누가 언제 어느 버전에 동의했는지가 복원 뒤에도 남게.
 * ai_usage(AI 호출 기록, B3-14)도 넣는다: 복원 뒤에도 이번 달 사용량·비용 경보가 이어지게.
 * extension_tokens(확장 연결, B3-18)는 0045(라-4 B3-53)로 표가 없어져 뺐다. 0045 전의 백업은 마이그레이션 수가 달라 복원하지 않는다.
 * body_profiles·weight_records(몸 정보와 몸무게 기록, B3-40)도 넣는다 (docs/api-v3.md 8.1).
 * deleted_weight_dates(지운 날 표시, B3-65)도 넣는다 (docs/api-v3.md 8.15). 복원하면 백업 때의 몸무게 기록·표시로 돌아간다.
 * conversations·conversation_turns(대화 기록, B3-37)도 넣는다 (docs/api-v3.md 8.1).
 * assistant_logs(말로 시키기 기록, 묶음 바 B3-75)도 넣는다 (docs/api-v3.md 19.3). 대화를 가리키므로 대화 뒤다.
 * personal_data_erasures(사용자가 지운 일, B3-37)는 deleted_accounts처럼 복원 때 비우지 않고 **더한다**(MERGED_TABLES).
 * 그리고 복원이 끝나기 전에 그 줄마다 지우기를 다시 한다. 백업 뒤에 사용자가 지운 대화·몸 정보가 되살아나지 않게 한다.
 * deleted_accounts(지운 계정 번호, B3-15)는 맨 뒤다. 복원 때 비우지 않고 백업의 줄을 **더한다**(MERGED_TABLES).
 * 그리고 복원이 끝나기 전에 이 표에 있는 번호의 계정을 다시 지운다. 백업 뒤에 지운 사람이 되살아나지 않게 한다.
 */
export const BACKUP_TABLES = [
  "user",
  "session",
  "account",
  "verification",
  "rate_limit",
  "consent_records",
  "body_profiles",
  "weight_records",
  "deleted_weight_dates",
  "conversations",
  "conversation_turns",
  "assistant_logs",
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
  "app_state",
  "personal_data_erasures",
  "deleted_accounts",
] as const;

/**
 * 복원 때 비우지 않고 백업의 줄을 더하는 표. 지금 DB의 줄(백업 뒤에 지운 계정)과 백업의 줄을 모두 남긴다.
 * 새 DB에 복원할 때도 백업 안의 지운 번호가 남는다. 행 수 검사는 "백업보다 적지 않음"이다.
 */
const MERGED_TABLES: ReadonlySet<string> = new Set([
  "personal_data_erasures",
  "deleted_accounts",
]);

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

export type RestoreResult = {
  rowCounts: Record<string, number>;
  /** 복원한 뒤 지운 계정 번호 표(deleted_accounts)로 다시 지운 계정 수 (B3-15). 행 수(rowCounts)는 다시 지우기 전 값이다. */
  reDeletedAccounts: number;
  /** 복원한 뒤 사용자가 지운 일(personal_data_erasures)로 다시 지운 대화 수 (B3-37 9번). */
  reErasedConversations: number;
  /** 복원한 뒤 ① 거둠(body_info)으로 다시 지운 몸 정보·몸무게 기록 줄 수 (B3-40 5번). 다시 거둔 동의 줄은 세지 않는다. */
  reErasedBodyRows: number;
  /** 복원한 뒤 기록 동의 끄기(assistant_logs)로 다시 지운 말로 시키기 기록 줄 수 (B3-75, api-v3 19.7). 다시 거둔 동의 줄은 세지 않는다. */
  reErasedAssistantLogs: number;
};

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
      names
        .filter((name) => !MERGED_TABLES.has(name))
        .map((name) => table(name)),
      sql`, `,
    );
    await tx.execute(sql`truncate table ${all} restart identity cascade`);
    for (const name of names) {
      await tx.execute(
        MERGED_TABLES.has(name)
          ? sql`insert into ${table(name)}
                select * from json_populate_recordset(null::${table(name)}, ${backup.tables[name]}::json)
                on conflict do nothing`
          : sql`insert into ${table(name)} overriding system value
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
      const expected = backup.manifest.rowCounts[name] ?? 0;
      const matches = MERGED_TABLES.has(name)
        ? rowCounts[name] >= expected
        : rowCounts[name] === expected;
      if (!matches) {
        throw new Error(
          `복원한 행 수가 다릅니다: ${name} ${rowCounts[name]}행 (백업 ${backup.manifest.rowCounts[name]}행). 되돌렸습니다.`,
        );
      }
    }
    // 지운 계정을 다시 지운다 (B3-15, 처리방침). 그 사람의 줄은 user를 가리키는 외래 키(on delete cascade)로 함께 지워진다
    let reDeletedAccounts = 0;
    if (names.includes("deleted_accounts")) {
      reDeletedAccounts = rowsOf<{ id: string }>(
        await tx.execute(
          sql`delete from public."user" where id in (select user_id from public.deleted_accounts) returning id`,
        ),
      ).length;
    }
    const erasures = names.includes("personal_data_erasures");
    const reErasedConversations = erasures ? await reEraseConversations(tx) : 0;
    const reErasedBodyRows = erasures ? await reEraseBodyInfo(tx) : 0;
    const reErasedAssistantLogs = erasures ? await reEraseAssistantLogs(tx) : 0;
    return {
      rowCounts,
      reDeletedAccounts,
      reErasedConversations,
      reErasedBodyRows,
      reErasedAssistantLogs,
    };
  });
}

/**
 * 사용자가 지운 대화를 다시 지운다 (B3-37 9번, docs/api-v3.md 8.1). 복원 트랜잭션 안에서 부른다. 다시 지운 대화 수를 돌려준다.
 * - conversation: 그 사람의 그 번호 대화. all_conversations: 그 사람의 대화 모두.
 * - 둘 다 지운 시각 전에 시작한 대화만 지운다. 복원 뒤 자동 번호가 다시 이어져 같은 번호의 새 대화가 생겨도,
 *   그 대화는 지운 뒤에 시작했으므로 지우지 않는다.
 * - body_info(① 거둠)는 reEraseBodyInfo가 한다 (B3-40).
 */
async function reEraseConversations(tx: Database): Promise<number> {
  const one = rowsOf<{ id: number }>(
    await tx.execute(
      sql`delete from public.conversations c using public.personal_data_erasures e
          where e.kind = 'conversation' and c.user_id = e.user_id and c.id = e.conversation_id
            and c.started_at <= e.erased_at
          returning c.id`,
    ),
  ).length;
  const all = rowsOf<{ id: number }>(
    await tx.execute(
      sql`delete from public.conversations c using public.personal_data_erasures e
          where e.kind = 'all_conversations' and c.user_id = e.user_id and c.started_at <= e.erased_at
          returning c.id`,
    ),
  ).length;
  return one + all;
}

/**
 * ① 몸 정보 저장 동의를 거둬 지운 몸 정보를 다시 지운다 (B3-40 5번, docs/api-v3.md 8.1). 복원 트랜잭션 안에서 부른다.
 * body_info 줄마다 그 사람의
 * - 몸 정보: 지운 시각 전에 만든 것(created_at)을 지운다. 다시 동의한 뒤 새로 만든 몸 정보는 그 뒤에 만들었으므로 남는다.
 * - 몸무게 기록: 지운 시각 전에 마지막으로 바뀐 것(updated_at)을 지운다. 거둘 때 모두 지웠으므로 그 뒤에 바뀐 줄은 다시 동의한 뒤의 것이다.
 * - ①·② 동의: 지운 시각 전에 한 동의 가운데 거두지 않은 것을 지운 시각에 거둔 것으로 적는다(이력은 남긴다).
 * - 지운 날 표시(B3-65): 지운 시각 전에 남긴 것을 지운다(① 거둘 때 모두 지웠다). 줄 수에는 넣지 않는다.
 * 다시 지운 몸 정보·몸무게 기록 줄 수를 돌려준다.
 */
async function reEraseBodyInfo(tx: Database): Promise<number> {
  const profiles = rowsOf<{ user_id: string }>(
    await tx.execute(
      sql`delete from public.body_profiles b using public.personal_data_erasures e
          where e.kind = 'body_info' and b.user_id = e.user_id and b.created_at <= e.erased_at
          returning b.user_id`,
    ),
  ).length;
  const weights = rowsOf<{ user_id: string }>(
    await tx.execute(
      sql`delete from public.weight_records w using public.personal_data_erasures e
          where e.kind = 'body_info' and w.user_id = e.user_id and w.updated_at <= e.erased_at
          returning w.user_id`,
    ),
  ).length;
  await tx.execute(
    sql`delete from public.deleted_weight_dates d using public.personal_data_erasures e
        where e.kind = 'body_info' and d.user_id = e.user_id and d.deleted_at <= e.erased_at`,
  );
  await tx.execute(
    sql`update public.consent_records c set withdrawn_at = e.erased_at
        from public.personal_data_erasures e
        where e.kind = 'body_info' and c.user_id = e.user_id
          and c.kind in ('body_storage', 'body_ai') and c.withdrawn_at is null and c.agreed_at <= e.erased_at`,
  );
  return profiles + weights;
}

/**
 * 말로 시키기 기록 동의를 꺼서 지운 기록을 다시 지운다 (묶음 바 B3-75, docs/api-v3.md 19.7). 복원 트랜잭션 안에서 부른다.
 * assistant_logs 줄마다 그 사람의
 * - 기록 줄: 지운 시각 전에 남긴 것(created_at)을 지운다. 다시 켠 뒤의 기록은 그 뒤에 남겼으므로 남는다.
 * - 기록 동의: 지운 시각 전에 한 동의 가운데 거두지 않은 것을 지운 시각에 거둔 것으로 적는다(이력은 남긴다).
 *   안 그러면 복원 뒤 끈 사람의 기록이 다시 쌓인다.
 * 대화 기록 모두 지우기(all_conversations, B3-78 3·7번)도 그 사람의 지운 시각 전 기록 줄을 지운다(한 문장 일 줄까지). 동의는 건드리지 않는다.
 * 한 대화 지우기(conversation)의 기록 줄은 대화를 다시 지울 때 cascade로 지워진다(reEraseConversations).
 * 다시 지운 기록 줄 수를 돌려준다.
 */
async function reEraseAssistantLogs(tx: Database): Promise<number> {
  const logs = rowsOf<{ id: number }>(
    await tx.execute(
      sql`delete from public.assistant_logs l using public.personal_data_erasures e
          where e.kind in ('assistant_logs', 'all_conversations') and l.user_id = e.user_id
            and l.created_at <= e.erased_at
          returning l.id`,
    ),
  ).length;
  await tx.execute(
    sql`update public.consent_records c set withdrawn_at = e.erased_at
        from public.personal_data_erasures e
        where e.kind = 'assistant_logs' and c.user_id = e.user_id
          and c.kind = 'assistant_log' and c.withdrawn_at is null and c.agreed_at <= e.erased_at`,
  );
  return logs;
}
