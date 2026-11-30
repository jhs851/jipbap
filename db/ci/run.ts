/**
 * GitHub Actions의 운영 단계 (docs/ops-automation-design.md 1장). `.github/workflows/pipeline.yml`이 부른다.
 *
 *   node db/ci/run.ts plan              적용할 마이그레이션 목록과 파괴적 SQL 경고 (읽기만)
 *   node db/ci/run.ts backup <폴더>     DB 데이터를 그 폴더에 백업 (읽기만. 암호화·업로드는 워크플로가 한다)
 *   node db/ci/run.ts migrate           마이그레이션 적용 + 시드 (db:prod:setup과 같은 일)
 *
 * 접속 조건은 db/ci/ci-target.ts. 출력에는 주소·비밀번호·프로젝트 ref·행 내용을 넣지 않는다 (공개 저장소의 실행 기록).
 * 표 이름과 행 수, 마이그레이션 이름만 출력한다.
 */
import { appendFileSync } from "node:fs";
import { count, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { exportBackup, writeBackup } from "../backup/backup-data.ts";
import { describeBackup } from "../backup/summary.ts";
import { countAppliedMigrations } from "../migration-count.ts";
import { MIGRATIONS_FOLDER } from "../migrations-folder.ts";
import { runScript } from "../run-script.ts";
import * as schema from "../schema.ts";
import { seedDatabase } from "../seed/seed-database.ts";
import { readTlsOptions } from "../tls.ts";
import { readCiConnection } from "./ci-target.ts";
import { findDestructiveStatements } from "./destructive-sql.ts";
import {
  pendingEntries,
  readJournal,
  readMigrationSql,
} from "./pending-migrations.ts";

const CONNECT_TIMEOUT_MS = 15_000;

function connect(): { pool: Pool; target: string } {
  const result = readCiConnection(process.env);
  if (!result.ok) throw new Error(result.reason);
  const { connection } = result;
  // 주소에서 뽑은 비밀번호를 로그에서 가린다 (GitHub은 비밀과 글자가 정확히 같을 때만 가린다).
  console.log(`::add-mask::${connection.password}`);
  const pool = new Pool({
    host: connection.host,
    port: connection.port,
    user: connection.user,
    password: connection.password,
    database: connection.database,
    max: 1,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    ssl: readTlsOptions(),
  });
  pool.on("error", () => {});
  return { pool, target: result.target };
}

function setOutput(name: string, value: string): void {
  const file = process.env.GITHUB_OUTPUT;
  if (file) appendFileSync(file, `${name}=${value}\n`);
}

async function lastAppliedAt(pool: Pool): Promise<number | null> {
  const db = drizzle(pool, { schema });
  const exists = await db.execute<{ found: boolean }>(
    sql`select to_regclass('drizzle.__drizzle_migrations') is not null as found`,
  );
  if (exists.rows[0]?.found !== true) return null;
  const last = await db.execute<{ created_at: string | null }>(
    sql`select max(created_at)::text as created_at from drizzle.__drizzle_migrations`,
  );
  const value = last.rows[0]?.created_at;
  return value === null || value === undefined ? null : Number(value);
}

async function plan(): Promise<void> {
  const { pool, target } = connect();
  try {
    const pending = pendingEntries(
      readJournal(MIGRATIONS_FOLDER),
      await lastAppliedAt(pool),
    );
    console.log(
      `[plan] 대상 ${target}: 적용할 마이그레이션 ${pending.length}개${pending.length > 0 ? ` (${pending.map((e) => e.tag).join(", ")})` : ""}`,
    );
    let warnings = 0;
    for (const entry of pending) {
      for (const finding of findDestructiveStatements(
        readMigrationSql(MIGRATIONS_FOLDER, entry),
      )) {
        warnings += 1;
        // 2026-12-01 심바 결정: 멈추지 않고 경고만. 백업이 성공하면 그대로 적용한다.
        console.log(
          `::warning title=파괴적 SQL (${entry.tag})::${finding.kind}: ${finding.statement}`,
        );
      }
    }
    if (warnings > 0) {
      console.log(
        `[plan] 파괴적 SQL 경고 ${warnings}개. 멈추지 않는다 (백업 뒤 적용). 되돌리려면 이 실행의 백업으로 복원한다.`,
      );
    }
    setOutput("pending", String(pending.length));
    setOutput("destructive", String(warnings));
  } finally {
    await pool.end();
  }
}

async function backup(folder: string | undefined): Promise<void> {
  if (folder === undefined || folder.trim() === "") {
    throw new Error("백업 폴더를 적어 주세요: node db/ci/run.ts backup <폴더>");
  }
  const { pool, target } = connect();
  try {
    // 사람이 만든 운영 백업(db:prod:backup)과 같은 이름 "prod"를 쓴다. 복원 도구는 이름을 보지 않는다.
    const data = await exportBackup(
      drizzle(pool, { schema }),
      target === "production" ? "prod" : "staging",
    );
    writeBackup(folder, data);
    console.log(`[backup] 대상 ${target}: 백업을 만들었다`);
    console.log(describeBackup(data.manifest));
  } finally {
    await pool.end();
  }
}

async function migrateAndSeed(): Promise<void> {
  const { pool, target } = connect();
  const db = drizzle(pool, { schema });
  try {
    const before = await countAppliedMigrations(db);
    // 대기 중인 마이그레이션 전부를 한 트랜잭션으로 적용한다. 실패하면 하나도 적용되지 않는다.
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    const after = await countAppliedMigrations(db);
    console.log(
      `[migrate] 대상 ${target}: 새로 적용 ${after - before}개, 지금까지 적용 ${after}개`,
    );
    const seeded = await seedDatabase(db);
    const [ingredientCount] = await db
      .select({ value: count() })
      .from(schema.ingredients);
    const [recipeCount] = await db
      .select({ value: count() })
      .from(schema.recipes);
    console.log(
      `[migrate] 시드: 새로 넣은 재료 ${seeded.ingredientsAdded}개, 레시피 ${seeded.recipesAdded}개, ` +
        `설정 기본값 ${seeded.settingsAdded ? "넣음" : "이미 있음"}. 지금 재료 ${ingredientCount?.value}개, 레시피 ${recipeCount?.value}개`,
    );
  } finally {
    await pool.end();
  }
}

const [command, argument] = process.argv.slice(2);
await runScript(`CI ${command ?? "(명령 없음)"}`, async () => {
  if (command === "plan") return plan();
  if (command === "backup") return backup(argument);
  if (command === "migrate") return migrateAndSeed();
  throw new Error("명령은 plan, backup <폴더>, migrate 중 하나다.");
});
