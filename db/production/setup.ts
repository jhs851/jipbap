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
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { count } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { isRunningOnVercel } from "../e2e/local-target.ts";
import { countAppliedMigrations } from "../migration-count.ts";
import { MIGRATIONS_FOLDER } from "../migrations-folder.ts";
import { runScript } from "../run-script.ts";
import * as schema from "../schema.ts";
import { seedDatabase } from "../seed/seed-database.ts";
import { readTlsOptions } from "../tls.ts";
import {
  describeRejection,
  isPasswordPlaceholder,
  readDevelopmentProjectRefs,
  readProductionTarget,
} from "./target.ts";
import { askHidden, askVisible, assertInteractive } from "./terminal-input.ts";

const CONFIRM_WORD = "prod";
const CONNECT_TIMEOUT_MS = 10_000;

function readEnvLocal(): string | null {
  try {
    return readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
  } catch {
    return null;
  }
}

function passwordInUrl(url: string): string {
  return URL.canParse(url) ? decodeURIComponent(new URL(url).password) : "";
}

await runScript("운영용 DB 준비", async () => {
  if (isRunningOnVercel(process.env)) {
    throw new Error("Vercel에서는 실행하지 않습니다.");
  }
  // 무엇이든 출력하거나 읽기 전에, 사람이 치는 터미널인지부터 본다.
  assertInteractive();
  // 인증서가 없으면 주소를 묻기 전에 멈춘다.
  const tls = readTlsOptions();

  const developmentRefs = readDevelopmentProjectRefs(readEnvLocal());
  console.log("운영용 Supabase 프로젝트에 테이블과 시드를 넣습니다.");
  console.log(
    developmentRefs.length === 0
      ? "[주의] .env.local에서 개발용 프로젝트 주소를 찾지 못해, 개발용과 같은 프로젝트인지 비교하지 못합니다."
      : `개발용 프로젝트(.env.local): ${developmentRefs.join(", ")}  ← 이것과 같은 프로젝트면 멈춥니다.`,
  );
  console.log("");

  const url = await askHidden(
    "운영용 프로젝트 Connect 창의 Session pooler 주소를 붙여 넣고 Enter (화면에 보이지 않습니다): ",
  );
  const password = isPasswordPlaceholder(passwordInUrl(url))
    ? await askHidden(
        "주소에 비밀번호 자리 표시가 있습니다. 운영용 DB 비밀번호를 붙여 넣고 Enter (화면에 보이지 않습니다): ",
      )
    : null;

  const result = readProductionTarget(url, password, developmentRefs);
  if (!result.ok) {
    throw new Error(describeRejection(result.reason));
  }
  const { target } = result;

  console.log("");
  console.log(`대상 프로젝트: ${target.projectRef}`);
  console.log(`대상 호스트:   ${target.host}:${target.port} (Session pooler)`);
  console.log(
    "Supabase 대시보드에서 운영용 프로젝트를 열었을 때 브라우저 주소의 /project/ 뒤 글자와 위의 '대상 프로젝트'가 같은지 확인하세요.",
  );
  const answer = await askVisible(
    `같으면 ${CONFIRM_WORD} 를 치고 Enter (그 밖의 입력은 멈춤): `,
  );
  if (answer !== CONFIRM_WORD) {
    throw new Error(
      "확인 답이 아니어서 멈췄습니다. 아무것도 바꾸지 않았습니다.",
    );
  }

  const pool = new Pool({
    host: target.host,
    port: target.port,
    user: target.user,
    password: target.password,
    database: target.database,
    max: 1,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    ssl: tls,
  });
  pool.on("error", () => {});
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
