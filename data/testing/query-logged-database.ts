/**
 * 보낸 SQL을 모두 적어 두는 테스트용 메모리 DB (B3-02).
 *
 * 로그인 검사 테스트가 "거절할 때 사용자 데이터 표에 닿지 않는다"를 확인하려고 쓴다.
 * 같은 PGlite에 붙은 Drizzle 두 개를 준다: 앱 자리에 끼울 기록하는 db와, 준비·확인용으로 기록하지 않는 plain.
 * app/ 아래의 테스트는 db/를 import하지 못하므로(린트 규칙) 이 파일이 대신 부른다.
 */
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../../db/schema.ts";
import { createSeededDatabase } from "./seeded-database.ts";

export async function createQueryLoggedDatabase() {
  const test = await createSeededDatabase();
  const queries: string[] = [];
  const db = drizzle(test.client, {
    schema,
    logger: { logQuery: (query) => queries.push(query) },
  });
  return {
    /** 앱의 DB 자리에 끼울 값. 보낸 SQL이 queries에 쌓인다. */
    db,
    /** 기록하지 않는 같은 DB. */
    plain: test.db,
    queries,
    /** 전환 뒤 모드(true)와 전환 전 모드(false)를 바꾼다 (app_state.multi_user_since). */
    setMultiUserMode: async (on: boolean) => {
      await test.db
        .update(schema.appState)
        .set({ multiUserSince: on ? new Date() : null });
    },
    close: () => test.close(),
  };
}

export type QueryLoggedDatabase = Awaited<
  ReturnType<typeof createQueryLoggedDatabase>
>;
