import "server-only";

/**
 * 로그인·신청 시도 기록(`rate_limit` 표, B3-16) 정리. 하루 한 번 DB 깨우기 예약 작업(/api/cron/wake-db)이 부른다.
 *
 * Better Auth는 DB에 둔 한도 기록을 지우지 않는다 ("IP 주소 + 주소"마다 한 줄, 다음 시도 때 덮어씀, 1.7.29 rate-limiter).
 * 그대로 두면 접속 IP가 계속 남으므로, 마지막 시도로부터 24시간이 지난 줄을 지운다 (리더십 결정 2026-12-01).
 * 한도 창은 가장 긴 것이 1시간(신청)이라 지워도 판정은 달라지지 않는다. 처리방침에는 "마지막 시도 뒤 최대 이틀"로 적는다
 * (매일 한 번 돌기 때문에 지우는 때가 최대 하루 늦다).
 */
import { lt } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { authRateLimits } from "../db/schema.ts";

/** 마지막 시도 뒤 이만큼 지난 줄을 지운다. */
export const RATE_LIMIT_RETENTION_MS = 24 * 60 * 60 * 1000;

/** 마지막 시도가 24시간보다 오래된 줄을 지우고 지운 개수를 돌려준다. 딱 24시간인 줄은 남긴다. */
export async function deleteStaleRateLimits(
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<number> {
  const deleted = await db
    .delete(authRateLimits)
    .where(
      lt(authRateLimits.lastRequest, now.getTime() - RATE_LIMIT_RETENTION_MS),
    )
    .returning({ id: authRateLimits.id });
  return deleted.length;
}
