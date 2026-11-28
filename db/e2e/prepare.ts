/**
 * E2E 테스트가 시작 상태를 만드는 데 쓰는 준비 함수 (B-21 4·7번). Playwright 테스트 파일(e2e/)에서 부른다.
 * 앱 코드(app/, data/)는 쓰지 않는다. 쓰는 법은 docs/api.md의 "E2E 준비물"에 있다.
 *
 * 함수마다 E2E 테스트용 DB에 따로 접속했다가 닫는다. 주소 검사와 DB 안의 표시 확인을 매번 거친다.
 */
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { MIGRATIONS_FOLDER } from "../migrations-folder.ts";
import type { SeedResult } from "../seed/seed-database.ts";
import {
  insertWeekPlan,
  type WeekPlanSpec,
} from "../testing/insert-week-plan.ts";
import { connectE2e } from "./connect.ts";
import { assertE2eMarker } from "./marker.ts";
import { resetDatabase } from "./reset-database.ts";

/**
 * DB를 시드 직후 상태로 되돌린다. 테스트마다 맨 앞에서 부른다.
 * 그 사이에 새 마이그레이션 파일이 생겼으면 먼저 적용한다.
 */
export async function resetE2eDatabase(): Promise<SeedResult> {
  const { db, close } = connectE2e();
  try {
    await assertE2eMarker(db);
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    return await resetDatabase(db);
  } finally {
    await close();
  }
}

/**
 * 메뉴 이름으로 적은 한 주 식단을 넣는다. "확정된 주", "외식이 있는 주" 같은 시작 상태를 만든다.
 * 규칙 검사를 하지 않고 적은 그대로 넣는다. 같은 주에 식단이 있으면 바꿔 넣는다.
 */
export async function insertE2eWeekPlan(spec: WeekPlanSpec): Promise<void> {
  const { db, close } = connectE2e();
  try {
    await assertE2eMarker(db);
    await insertWeekPlan(db, spec);
  } finally {
    await close();
  }
}
