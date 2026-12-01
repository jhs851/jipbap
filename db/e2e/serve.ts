/**
 * E2E 테스트용 로컬 DB 서버를 띄운다. `pnpm e2e:db`로 실행한다. 쿠팡 확장 Playwright는 테스트를 시작할 때 스스로 띄우고,
 * 앱 Maestro(`pnpm --filter mobile e2e`)를 손으로 돌릴 때는 이 명령으로 띄운다 (v1 웹 Playwright는 F2-30에서 걷어냈다).
 *
 * 띄울 때마다 빈 메모리 DB에서 시작한다: "E2E 테스트용" 표시 → 마이그레이션 → 고정 계정과 그 사람의 시드(db/e2e/reset-database.ts) → 포트 열기.
 * 포트가 열렸다면 준비가 끝난 것이다. 끄면(Ctrl+C) 데이터는 사라진다. 파일을 남기지 않는다.
 */
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { MIGRATIONS_FOLDER } from "../migrations-folder.ts";
import { runScript } from "../run-script.ts";
import * as schema from "../schema.ts";
import { startLocalE2eServer } from "./local-server.ts";
import {
  isRunningOnVercel,
  LOCAL_E2E_HOST,
  LOCAL_E2E_PORT,
} from "./local-target.ts";
import { createE2eMarker } from "./marker.ts";
import { resetDatabase } from "./reset-database.ts";

await runScript("E2E용 로컬 DB", async () => {
  if (isRunningOnVercel(process.env)) {
    throw new Error("Vercel에서는 E2E용 DB를 띄우지 않습니다.");
  }
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await createE2eMarker(db);
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  // 빈 DB에 고정 계정과 그 사람의 시드를 넣는다 (초기화와 같은 일)
  const seeded = await resetDatabase(db);

  const server = await startLocalE2eServer(client, LOCAL_E2E_PORT).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== "EADDRINUSE") throw error;
      throw new Error(
        `${LOCAL_E2E_PORT}번 포트를 이미 다른 프로그램이 쓰고 있습니다. 먼저 띄워 둔 pnpm e2e:db가 있으면 끄고 다시 실행해 주세요.`,
      );
    },
  );
  console.log(
    `[성공] E2E용 로컬 DB: ${LOCAL_E2E_HOST}:${server.port}에서 듣는 중 ` +
      `(재료 ${seeded.ingredientsAdded}개, 레시피 ${seeded.recipesAdded}개, 식단 0개). 끄려면 Ctrl+C.`,
  );

  const stop = async () => {
    await server.close();
    await client.close();
    process.exit(0);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
});
