/**
 * 이번에 적용할 마이그레이션을 정한다 (docs/ops-automation-design.md 4.1).
 * drizzle 마이그레이터와 같은 기준이다: DB의 `drizzle.__drizzle_migrations`에서 가장 늦은 created_at보다
 * 뒤인 저널 항목(`when`)이 대상이다 (node_modules/drizzle-orm/pg-core/dialect.js의 migrate).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export type JournalEntry = { idx: number; when: number; tag: string };

export function readJournal(migrationsFolder: string): JournalEntry[] {
  const journal = JSON.parse(
    readFileSync(join(migrationsFolder, "meta", "_journal.json"), "utf8"),
  ) as { entries: JournalEntry[] };
  return journal.entries;
}

/** lastAppliedAt이 null이면 아직 아무것도 적용하지 않은 DB다 (전부 대상). */
export function pendingEntries(
  entries: readonly JournalEntry[],
  lastAppliedAt: number | null,
): JournalEntry[] {
  return entries.filter(
    (entry) => lastAppliedAt === null || lastAppliedAt < entry.when,
  );
}

export function readMigrationSql(
  migrationsFolder: string,
  entry: JournalEntry,
): string {
  return readFileSync(join(migrationsFolder, `${entry.tag}.sql`), "utf8");
}
