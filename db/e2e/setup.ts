/**
 * E2E 테스트용 DB 준비. `pnpm e2e:db:setup`으로 실행한다. 새 E2E 전용 프로젝트에 한 번 한다. 여러 번 해도 된다.
 *
 * 1. 빈 DB인지 확인하고 "E2E 테스트용" 표시를 만든다. 이미 테이블이 있고 표시가 없는 DB면 아무것도 하지 않고 끝낸다.
 * 2. 마이그레이션을 적용하고 시드를 넣는다.
 */
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { MIGRATIONS_FOLDER } from "../migrations-folder.ts";
import { runScript } from "../run-script.ts";
import { seedDatabase } from "../seed/seed-database.ts";
import { connectE2e } from "./connect.ts";
import { createE2eMarker } from "./marker.ts";

await runScript("E2E용 DB 준비", async () => {
  const { db, close } = connectE2e();
  try {
    await createE2eMarker(db);
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    const seeded = await seedDatabase(db);
    console.log(
      `[성공] E2E용 DB 준비: 테스트용 표시 있음, 마이그레이션 적용, ` +
        `새로 넣은 재료 ${seeded.ingredientsAdded}개, 레시피 ${seeded.recipesAdded}개.`,
    );
  } finally {
    await close();
  }
});
