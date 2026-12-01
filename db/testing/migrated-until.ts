/**
 * 마이그레이션을 어느 태그까지만 적용한 메모리 DB (B3-07). 운영이 그 상태일 때 다음 마이그레이션을 시험한다.
 * 마이그레이션 폴더를 임시 폴더에 복사하고 저널을 그 태그까지로 자른다. 나머지는 applyAll로 적용한다.
 */
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { MIGRATIONS_FOLDER } from "../migrations-folder.ts";
import * as schema from "../schema.ts";

type Journal = { entries: { tag: string }[] };

export async function createDatabaseMigratedUntil(lastTag: string) {
  const folder = mkdtempSync(join(tmpdir(), "jipbap-migrated-until-"));
  cpSync(MIGRATIONS_FOLDER, folder, { recursive: true });
  const journalPath = join(folder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as Journal;
  const last = journal.entries.findIndex((entry) => entry.tag === lastTag);
  if (last < 0) throw new Error(`없는 마이그레이션: ${lastTag}`);
  writeFileSync(
    journalPath,
    JSON.stringify({ ...journal, entries: journal.entries.slice(0, last + 1) }),
  );
  const client = new PGlite();
  const db = drizzle(client, { schema });
  try {
    await migrate(db, { migrationsFolder: folder });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  return {
    client,
    db,
    /** 남은 마이그레이션을 모두 적용한다 (운영 자동화와 같이 한 번에). */
    applyAll: () => migrate(db, { migrationsFolder: MIGRATIONS_FOLDER }),
    close: () => client.close(),
  };
}
