/**
 * `pnpm prod-read`의 조회 한 번 (api-v3 19.12). 읽기 전용 트랜잭션 하나에서 SELECT 문 하나를 돌리고 늘 되돌린다.
 *
 * 겹겹이 막는다:
 * 1. 이 함수가 SQL을 먼저 거른다(sql-guard.ts). SELECT·WITH 문 하나가 아니면 DB에 보내지 않는다.
 * 2. 문 하나만 받는 길(확장 프로토콜, runSingle)로 보낸다. 세미콜론으로 붙인 두 번째 문은 DB가 거절한다.
 * 3. `begin read only` 트랜잭션 안에서 돌리고 끝나면 rollback한다. 문 하나가 오래 걸리면 statement_timeout이 끊는다.
 * 4. 역할 자체가 SELECT 권한만 있고, RLS 정책으로 한 사람의 줄만 본다(scripts/assistant-log/reader-role.ts).
 */
import type { SqlClient } from "../assistant-log/reader-role.ts";
import { ProdReadUsageError } from "./args.ts";
import type { ReadResult } from "./format.ts";
import { checkReadOnlySql } from "./sql-guard.ts";

export const STATEMENT_TIMEOUT = "20s";

export type ReadClient = SqlClient & {
  /** 문 하나만 받는 길로 보내고 칸 이름과 줄(배열)을 돌려준다. */
  runSingle: (sql: string) => Promise<ReadResult>;
};

export async function runReadOnlyQuery(
  client: ReadClient,
  input: string,
): Promise<ReadResult> {
  const check = checkReadOnlySql(input);
  if (!check.ok) {
    throw new ProdReadUsageError(`${check.reason} DB에 보내지 않았습니다.`);
  }
  await client.query("begin read only");
  try {
    await client.query(`set local statement_timeout = '${STATEMENT_TIMEOUT}'`);
    return await client.runSingle(check.sql);
  } finally {
    await client.query("rollback");
  }
}
