import "server-only";

/**
 * 하루 한 번 DB를 깨우는 질의 (B-22, docs/stack.md T9). 서버 전용이다.
 *
 * Supabase 무료 프로젝트는 7일 동안 DB 활동이 적으면 일시 정지된다 (docs/stack.md 3.4.1).
 * Vercel의 예약 실행(Cron)이 하루 한 번 /api/cron/wake-db를 부르고, 그 주소가 이 함수를 부른다.
 *
 * - B-02의 실제 테이블 두 개(settings, recipes)에서 한 줄씩 읽기만 한다. 데이터를 바꾸지 않는다 (3번).
 * - 이 작업을 위한 테이블은 따로 만들지 않는다 (3번).
 * - 효과는 보장되지 않는다. 이 질의가 Supabase의 "활동"으로 세어지는지 공식 확인이 없다 (T9).
 * - 테스트는 인자로 메모리 DB를 넘긴다. 앱에서는 생략한다.
 */
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { recipes, settings } from "../db/schema.ts";

export type WakeDatabaseResult = {
  /** 질의가 끝난 테이블 이름. 응답과 로그에 그대로 실어도 되는 값이다. */
  tables: string[];
};

export async function wakeDatabase(
  db: Database = getDb(),
): Promise<WakeDatabaseResult> {
  await db.select({ userId: settings.userId }).from(settings).limit(1);
  await db.select({ id: recipes.id }).from(recipes).limit(1);
  return { tables: ["settings", "recipes"] };
}
