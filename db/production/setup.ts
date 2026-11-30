/**
 * 운영용 DB 준비: 마이그레이션과 시드를 운영용 Supabase 프로젝트에 넣는다. `pnpm db:prod:setup`으로 실행한다 (B-19).
 *
 * 비밀 값을 어디에도 남기지 않는 방식이다.
 * - 운영용 주소는 파일이나 환경 변수에서 읽지 않는다. 실행할 때 터미널에서 화면에 보이지 않게 붙여 넣는다.
 *   그래서 주소가 .env 파일, 셸 기록, 채팅, 커밋에 남지 않는다.
 * - 이 명령은 .env.local을 환경 변수로 불러오지 않는다 (package.json에 --env-file이 없다). DATABASE_URL 등은 읽지 않는다.
 *   .env.local은 "개발용 프로젝트가 어느 것인지" 비교하는 데만 읽는다. 같은 프로젝트면 거절한다.
 *
 * 잘못된 DB에 쓰지 않게 하는 장치:
 * 1. Supabase 세션 모드 풀러 주소(….pooler.supabase.com:5432, 사용자 postgres.[ref])만 받는다.
 * 2. .env.local의 개발용 프로젝트와 같은 프로젝트면 접속하지 않는다.
 * 3. 접속하기 전에 대상 프로젝트 ref를 보여 주고 `prod`를 직접 쳐야 진행한다.
 * 4. 사람이 직접 치는 터미널에서만 돈다. Vercel에서는 돌지 않는다.
 * 5. 서버 인증서를 검증한다 (db/tls.ts). TLS 없이 접속하는 예외는 이 명령에 없다.
 *
 * 여러 번 실행해도 된다. 마이그레이션은 아직 적용하지 않은 것만, 시드는 없는 것만 넣는다.
 * 그래서 나중에 DB 구조가 바뀌었을 때(새 마이그레이션 파일) 운영에 적용하는 명령도 이것이다.
 */
import { count } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { countAppliedMigrations } from "../migration-count.ts";
import { MIGRATIONS_FOLDER } from "../migrations-folder.ts";
import { runScript } from "../run-script.ts";
import * as schema from "../schema.ts";
import { seedDatabase } from "../seed/seed-database.ts";
import { connectProduction } from "./connect.ts";

await runScript("운영용 DB 준비", async () => {
  // 주소 받기·대상 확인·prod 입력·터미널 검사는 db/production/connect.ts (db:prod:backup·restore와 같다)
  const { pool } = await connectProduction(
    "운영용 Supabase 프로젝트에 테이블과 시드를 넣습니다.",
  );
  const db = drizzle(pool, { schema });
  try {
    const before = await countAppliedMigrations(db);
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    const after = await countAppliedMigrations(db);
    console.log(
      `[성공] 마이그레이션: 새로 적용 ${after - before}개, 지금까지 적용 ${after}개`,
    );

    const seeded = await seedDatabase(db);
    const [ingredientCount] = await db
      .select({ value: count() })
      .from(schema.ingredients);
    const [recipeCount] = await db
      .select({ value: count() })
      .from(schema.recipes);
    console.log(
      `[성공] 시드: 새로 넣은 재료 ${seeded.ingredientsAdded}개, 레시피 ${seeded.recipesAdded}개, ` +
        `설정 기본값 ${seeded.settingsAdded ? "넣음" : "이미 있음"}. ` +
        `지금 운영용 DB에는 재료 ${ingredientCount?.value}개, 레시피 ${recipeCount?.value}개가 있습니다.`,
    );
  } finally {
    await pool.end();
  }
});
