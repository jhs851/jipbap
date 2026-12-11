/**
 * E2E 테스트가 시작 상태를 만드는 데 쓰는 준비 함수 (B-21 4·7번). 앱 Maestro의 시작 상태 준비(e2e/app-prepare/)가 부른다
 * (v1 웹 Playwright 테스트 e2e/*.e2e.ts는 F2-30에서, PC 쿠팡 확장 E2E는 F3-45에서 걷어냈다).
 * 앱 코드(app/, data/)는 쓰지 않는다. 쓰는 법은 docs/archive/api.md의 "E2E 준비물"에 있다.
 *
 * 함수마다 E2E용 로컬 DB(db/e2e/local-target.ts의 주소)에 접속했다가 닫는다. 다른 DB에는 접속할 수 없다.
 */
import type { Settings } from "../../domain/settings.ts";
import type { Database } from "../database.ts";
import {
  insertWeekPlan,
  type WeekPlanSpec,
} from "../testing/insert-week-plan.ts";
import { updateSettings } from "../testing/update-settings.ts";
import { connectE2e, explainConnectionError } from "./connect.ts";
import { assertE2eMarker } from "./marker.ts";
import {
  type E2eResetResult,
  e2eAccountId,
  resetDatabase,
} from "./reset-database.ts";

async function withE2eDatabase<Result>(
  run: (db: Database) => Promise<Result>,
): Promise<Result> {
  const { db, close } = connectE2e();
  try {
    await assertE2eMarker(db);
    return await run(db);
  } catch (error) {
    throw explainConnectionError(error);
  } finally {
    await close();
  }
}

/** DB를 시드 직후 상태로 되돌린다(고정 계정 하나와 그 사람의 시드). 테스트마다 맨 앞에서 부른다. */
export function resetE2eDatabase(): Promise<E2eResetResult> {
  return withE2eDatabase((db) => resetDatabase(db));
}

/**
 * 메뉴 이름으로 적은 한 주 식단을 넣는다. "확정된 주", "외식이 있는 주" 같은 시작 상태를 만든다.
 * 규칙 검사를 하지 않고 적은 그대로 넣는다. 같은 주에 식단이 있으면 바꿔 넣는다. 주인은 고정 계정(레시피의 유일한 주인)이다.
 */
export function insertE2eWeekPlan(spec: WeekPlanSpec): Promise<void> {
  return withE2eDatabase((db) => insertWeekPlan(db, spec));
}

/**
 * 고정 계정의 설정 일부 항목만 바꾼다. "기준 단백질 200 g" 같은 시작 상태를 만든다. 적지 않은 항목은 지금 값 그대로다.
 * 설정 화면에서 저장할 수 없는 값(범위 밖 등)이면 아무것도 바꾸지 않고 오류를 던진다. 바뀐 뒤의 설정 전체를 돌려준다.
 */
export function updateE2eSettings(patch: Partial<Settings>): Promise<Settings> {
  return withE2eDatabase(async (db) =>
    updateSettings(db, await e2eAccountId(db), patch),
  );
}
