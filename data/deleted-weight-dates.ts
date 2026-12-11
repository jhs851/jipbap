import "server-only";

/**
 * 지운 날 표시 (v3 묶음 바 B3-65, C-18, docs/api-v3.md 8.15 "지운 날"). 서버 전용이다.
 *
 * 사용자가 몸무게 기록 한 날을 지우면 그 날짜를 남기고, 그 날의 건강 앱 값은 다시 저장하지 않는다.
 * 그 날에 직접 넣으면 표시를 지운다(★ 팀 기본값 3). 모두 lockBodyWrites를 잡은 트랜잭션 안에서 부른다.
 */
import { and, eq, inArray } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { deletedWeightDates } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";

/** 그 날을 지운 날로 남긴다. 이미 있으면 지운 시각만 지금으로. */
export async function markDeletedWeightDate(
  tx: Database,
  userId: UserId,
  date: string,
  now: Date,
): Promise<void> {
  await tx
    .insert(deletedWeightDates)
    .values({ userId, date, deletedAt: now })
    .onConflictDoUpdate({
      target: [deletedWeightDates.userId, deletedWeightDates.date],
      set: { deletedAt: now },
    });
}

/** 그 날에 직접 넣었으므로 지운 날 표시를 지운다. 없으면 아무 일도 없다. */
export async function clearDeletedWeightDate(
  tx: Database,
  userId: UserId,
  date: string,
): Promise<void> {
  await tx
    .delete(deletedWeightDates)
    .where(
      and(
        eq(deletedWeightDates.userId, userId),
        eq(deletedWeightDates.date, date),
      ),
    );
}

/** dates 가운데 그 사람이 지운 날. */
export async function deletedWeightDatesAmong(
  tx: Database,
  userId: UserId,
  dates: readonly string[],
): Promise<Set<string>> {
  if (dates.length === 0) return new Set();
  const rows = await tx
    .select({ date: deletedWeightDates.date })
    .from(deletedWeightDates)
    .where(
      and(
        eq(deletedWeightDates.userId, userId),
        inArray(deletedWeightDates.date, [...dates]),
      ),
    );
  return new Set(rows.map((row) => row.date));
}
