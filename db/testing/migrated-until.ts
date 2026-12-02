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

/**
 * 이름이 suffix로 끝나는 마이그레이션의 바로 앞 태그 (예: "_recipe_meal_add" → 그 앞 태그).
 * 번호가 바뀌어도(두 사람이 같은 번호를 만들어 다시 만든 경우) 테스트가 그 마이그레이션 "전" 상태를 가리키게 한다.
 */
export function tagBefore(suffix: string): string {
  const journal = JSON.parse(
    readFileSync(join(MIGRATIONS_FOLDER, "meta", "_journal.json"), "utf8"),
  ) as Journal;
  const index = journal.entries.findIndex((entry) =>
    entry.tag.endsWith(suffix),
  );
  if (index < 1) throw new Error(`앞 태그가 없는 마이그레이션: ${suffix}`);
  return journal.entries[index - 1].tag;
}

/** 끼니를 옮기기 전(v3 B3-23, recipe_meal_add 전) 마지막 태그. 레시피 표에 옛 slot 칸이 있다. */
export const LAST_BEFORE_RECIPE_MEAL = tagBefore("_recipe_meal_add");
