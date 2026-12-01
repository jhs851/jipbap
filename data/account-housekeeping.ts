import "server-only";

/**
 * 계정 정리와 신청 감시 (B3-15 8번, 리더십 결정 2026-12-01). 하루 한 번 DB 깨우기 예약 작업(/api/cron/wake-db)이 부른다.
 *
 * - 신청서 전(incomplete) 상태로 만들어진 지 24시간이 지난 계정을 지운다. Apple·Google로 로그인만 하고 신청을 마치지 않은
 *   사람의 이름·이메일을 남기지 않는다. 세션·로그인 수단은 user를 가리키는 외래 키(on delete cascade)로 함께 지워진다.
 *   신청자(pending)와 승인된 사용자(approved)는 지우지 않는다.
 * - 상태별 계정 수를 센다. 가입 주소가 열린 동안 낯선 신청이 있는지 서버 기록(Vercel 로그)으로 매일 본다.
 * - 둘 다 개수만 돌려준다. 이메일·이름·계정 번호는 돌려주지 않는다 (로그에 남기지 않기 위해).
 *
 * - 지우는 것은 계정 삭제와 같은 함수다(data/account-deletion.ts): Apple·Google 토큰을 취소하고(실패해도 계속), 지운 번호를 남긴다.
 * - 90일이 지난 지운 계정 번호를 지운다(그 번호가 든 백업이 더 없다, B3-15).
 */
import { and, count, eq, lt } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { authUsers } from "../db/schema.ts";
import { ACCOUNT_STATUSES, type AccountStatus } from "../domain/account.ts";
import {
  type DeleteAccountOptions,
  deleteAccount,
  purgeExpiredDeletedAccountIds,
} from "./account-deletion.ts";

/** 신청서 전 계정을 남겨 두는 시간. */
export const INCOMPLETE_ACCOUNT_TTL_MS = 24 * 60 * 60 * 1000;

/** 만들어진 지 24시간이 지난 신청서 전 계정을 지우고 지운 개수를 돌려준다. */
export async function deleteStaleIncompleteAccounts(
  db: Database = getDb(),
  now: Date = new Date(),
  options: Omit<DeleteAccountOptions, "onlyIf" | "now"> = {},
): Promise<number> {
  const cutoff = new Date(now.getTime() - INCOMPLETE_ACCOUNT_TTL_MS);
  const stale = await db
    .select({ id: authUsers.id })
    .from(authUsers)
    .where(
      and(eq(authUsers.status, "incomplete"), lt(authUsers.createdAt, cutoff)),
    );
  let deleted = 0;
  for (const { id } of stale) {
    // 지우기 직전에 다시 본다: 그 사이 신청서를 냈으면 지우지 않는다
    const done = await deleteAccount(db, id, {
      ...options,
      now,
      onlyIf: (user) => user.status === "incomplete" && user.createdAt < cutoff,
    });
    if (done) deleted += 1;
  }
  return deleted;
}

/** 90일이 지난 지운 계정 번호를 지운다 (B3-15). 지운 개수만 돌려준다. */
export function purgeDeletedAccountIds(
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<number> {
  return purgeExpiredDeletedAccountIds(db, now);
}

export type AccountCounts = Record<AccountStatus, number>;

/** 상태별 계정 수. 없는 상태는 0이다. */
export async function countAccountsByStatus(
  db: Database = getDb(),
): Promise<AccountCounts> {
  const rows = await db
    .select({ status: authUsers.status, count: count() })
    .from(authUsers)
    .groupBy(authUsers.status);
  const counts = Object.fromEntries(
    ACCOUNT_STATUSES.map((status) => [status, 0]),
  ) as AccountCounts;
  for (const row of rows) counts[row.status as AccountStatus] = row.count;
  return counts;
}
