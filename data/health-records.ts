import "server-only";

/**
 * 건강 앱 값 받기 (v3 묶음 나 B3-46, docs/api-v3.md 8.5·8.6·8.15, 묶음 나 팀 기본값 8, 8장 N1 ③).
 *
 * - 한 트랜잭션에서 그 사람의 몸 정보 쓰기 잠금(lockBodyWrites)을 잡은 뒤 ① 유효를 본다. ①이 없거나 거뒀거나 다시 동의 전이면
 *   body_consent_required(주소가 403으로 바꿈)이고 아무것도 저장하지 않는다 (B3-46 6번, B3-40 1번). 그다음 400줄을 본다(too_many_rows).
 * - 줄마다(domain/health-records-input.ts) 검사하고 틀린 줄만 건너뛴다. 소수는 첫째 자리로 반올림한다.
 * - 날짜마다 한 줄(기본 키 (user_id, date)), 출처 "건강 앱". 그날 줄이 이미 있으면:
 *   - 직접 줄: 바꾸지 않는다(같은 날은 직접이 이김). unchanged로 센다.
 *   - 건강 앱 줄: 온 칸만 바꾼다(몸무게만 오면 체지방률은 그대로). 값이 같으면 쓰지 않고 unchanged로 센다 — 같은 줄을 두 번 보내도 줄도 updated_at도 그대로다.
 *   앱은 마지막으로 읽은 뒤의 값만 읽으므로(팀 기본값 8) 같은 날의 몸무게와 체지방률이 다른 때에 따로 올 수 있어, 빠진 칸을 지우지 않는다.
 * - 쓴 줄의 updated_at은 지금 시각이다(복원 때 다시 지우기 reEraseBodyInfo의 기준). 골격근량은 직접만이라 쓰지 않는다.
 * - 사용자가 지운 날(deleted_weight_dates, B3-65)은 저장하지 않고 unchanged로 센다. 앱은 skipped를 "범위를 벗어난 n일치"로 보이므로
 *   그쪽에 넣지 않는다(빌드 8 문구가 틀리지 않게). 그 날에 직접 넣으면 표시가 풀린다(data/body-profile.ts).
 * - 키는 받지 않는다 (팀 기본값 8). 건강 앱 줄은 AI 문맥에 들어가지 않는다(data/assistant/body-context.ts가 source로 거른다, api-v3 8.8).
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { weightRecords } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  parseHealthRows,
  type SaveHealthRecordsResult,
} from "../domain/health-records-input.ts";
import { hasValidBodyConsent, lockBodyWrites } from "./body-consent.ts";
import { deletedWeightDatesAmong } from "./deleted-weight-dates.ts";

/**
 * `POST /api/weight-records/health` (B3-46 1~6번). rows는 본문의 `rows` 배열(배열인지는 주소가 본다), today는 한국 날짜.
 * 결과: 새로 생기거나 바뀐 줄 saved, 그대로인 줄 unchanged, 건너뛴 줄 skipped.
 */
export async function saveHealthRecords(
  userId: UserId,
  rows: readonly unknown[],
  today: string,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<SaveHealthRecordsResult> {
  return db.transaction(async (tx): Promise<SaveHealthRecordsResult> => {
    await lockBodyWrites(tx, userId);
    if (!(await hasValidBodyConsent(userId, "body_storage", tx))) {
      return { ok: false, reason: "body_consent_required" };
    }
    const parsed = parseHealthRows(rows, today);
    if (!parsed.ok) return parsed;
    if (parsed.rows.length === 0) {
      return { ok: true, saved: 0, unchanged: 0, skipped: parsed.skipped };
    }

    const existing = await tx
      .select({
        date: weightRecords.date,
        weightKg: weightRecords.weightKg,
        bodyFatPct: weightRecords.bodyFatPct,
        source: weightRecords.source,
      })
      .from(weightRecords)
      .where(
        and(
          eq(weightRecords.userId, userId),
          inArray(
            weightRecords.date,
            parsed.rows.map((row) => row.date),
          ),
        ),
      );
    const byDate = new Map(existing.map((row) => [row.date, row]));
    const deletedDates = await deletedWeightDatesAmong(
      tx,
      userId,
      parsed.rows.map((row) => row.date),
    );

    const writes: (typeof weightRecords.$inferInsert)[] = [];
    let unchanged = 0;
    for (const row of parsed.rows) {
      const old = byDate.get(row.date);
      if (old?.source === "manual" || deletedDates.has(row.date)) {
        unchanged += 1;
        continue;
      }
      const weightKg = row.weightKg ?? old?.weightKg ?? null;
      const bodyFatPct = row.bodyFatPct ?? old?.bodyFatPct ?? null;
      if (
        old !== undefined &&
        old.weightKg === weightKg &&
        old.bodyFatPct === bodyFatPct
      ) {
        unchanged += 1;
        continue;
      }
      writes.push({
        userId,
        date: row.date,
        weightKg,
        skeletalMuscleKg: null,
        bodyFatPct,
        source: "health",
        updatedAt: now,
      });
    }

    if (writes.length > 0) {
      await tx
        .insert(weightRecords)
        .values(writes)
        .onConflictDoUpdate({
          target: [weightRecords.userId, weightRecords.date],
          set: {
            weightKg: sql`excluded.weight_kg`,
            bodyFatPct: sql`excluded.body_fat_pct`,
            updatedAt: sql`excluded.updated_at`,
          },
          // 잠금 안에서 읽은 뒤라 직접 줄은 위에서 걸렀다. 그래도 직접 줄은 어떤 경우에도 덮지 않는다.
          setWhere: sql`${weightRecords.source} = 'health'`,
        });
    }
    return {
      ok: true,
      saved: writes.length,
      unchanged,
      skipped: parsed.skipped,
    };
  });
}
