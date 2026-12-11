import "server-only";

/**
 * 몸 정보와 몸무게 기록 저장·읽기 (v3 묶음 나 B3-41, docs/api-v3.md 8.1·8.5·8.6, v3-plan 2.5 ⑤·⑥).
 *
 * - 저장(몸 정보, 몸무게 기록 넣기·고치기)은 한 트랜잭션에서 그 사람의 몸 정보 쓰기 잠금(lockBodyWrites)을 잡은 뒤 ① 유효를 본다.
 *   ①이 없거나 거뒀거나 다시 동의 전이면 body_consent_required(주소가 403으로 바꿈)이고 아무것도 저장하지 않는다 (B3-40 1·6번, B3-41 6번).
 *   그다음 칸을 검사한다(domain/body-profile-input.ts). 칸 오류면 invalid_input + errors이고 아무것도 저장하지 않는다.
 * - 읽기는 거절하지 않는다. ① 없음·거둠이면 빈 값이다(① 거두기가 지웠다). 다시 동의 전이면 저장된 것을 읽는다.
 * - 몸무게 기록 지우기는 ①을 보지 않는다: 자기 민감정보를 지우는 일은 다시 동의 전이어도 된다.
 * - 복원 때 다시 지우기(db/backup reEraseBodyInfo)의 기준을 지킨다: 몸 정보의 created_at은 처음 만든 때만 쓰고(고칠 때 바꾸지 않음),
 *   몸무게 기록의 updated_at은 쓸 때마다 지금 시각이다.
 * - 테스트는 today·db·now를 넘긴다. 앱의 주소는 today를 getTodayForApi로 구해 넘기고 db·now는 생략한다.
 */
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import { bodyProfiles, weightRecords } from "../db/schema.ts";
import type { UserId } from "../domain/account.ts";
import {
  type BodyProfileReadView,
  type BodyProfileView,
  isStaleWeight,
  type WeightRecordView,
} from "../domain/body-profile.ts";
import {
  type BodyProfileInput,
  parseBodyProfileInput,
  parseWeightRecordInput,
  type SaveBodyProfileResult,
  type SaveWeightRecordResult,
} from "../domain/body-profile-input.ts";
import { goalTargetOf, isGoalFinished } from "../domain/daily-standard.ts";
import {
  hasUnwithdrawnBodyConsent,
  hasValidBodyConsent,
  lockBodyWrites,
} from "./body-consent.ts";
import {
  clearDeletedWeightDate,
  markDeletedWeightDate,
} from "./deleted-weight-dates.ts";

type BodyProfileRow = typeof bodyProfiles.$inferSelect;

function profileViewOf(row: BodyProfileRow): BodyProfileView {
  return {
    birthYear: row.birthYear,
    sex: row.sex,
    heightCm: row.heightCm,
    heightSource: row.heightSource,
    activity: row.activity,
    strengthTraining: row.strengthTraining,
    goalKind: row.goalKind,
    goalAmountKg: row.goalAmountKg,
    goalWeeks: row.goalWeeks,
    goalSetOn: row.goalSetOn,
    goalTargetWeightKg: row.goalTargetWeightKg,
    goalTargetDate: row.goalTargetDate,
    bmrKcal: row.bmrKcal,
    bmrMeasuredOn: row.bmrMeasuredOn,
    bmrWeightKg: row.bmrWeightKg,
  };
}

/** 지금 몸무게: 몸무게가 있는 가장 최근 기록 (건강 앱 줄은 체지방률만 있을 수 있다). */
async function currentWeightOf(
  db: Database,
  userId: UserId,
): Promise<BodyProfileReadView["currentWeight"]> {
  const [row] = await db
    .select({
      date: weightRecords.date,
      weightKg: weightRecords.weightKg,
      source: weightRecords.source,
    })
    .from(weightRecords)
    .where(
      and(eq(weightRecords.userId, userId), isNotNull(weightRecords.weightKg)),
    )
    .orderBy(desc(weightRecords.date))
    .limit(1);
  if (row === undefined || row.weightKg === null) return null;
  return { date: row.date, weightKg: row.weightKg, source: row.source };
}

/**
 * `GET /api/body-profile` (B3-41 1·5번). 몸 정보, 지금 몸무게, 오래된 몸무게(14일 넘게 앞). ① 없음·거둠이면 모두 null.
 * 몸무게 기록을 모두 지우면 currentWeight가 null이다 — 추천·다시 계산(B3-43)은 이것으로 no_current_weight를 낸다.
 */
export async function getBodyProfileView(
  userId: UserId,
  today: string,
  db: Database = getDb(),
): Promise<BodyProfileReadView> {
  const empty = { profile: null, currentWeight: null, staleWeight: null };
  if (!(await hasUnwithdrawnBodyConsent(userId, "body_storage", db))) {
    return empty;
  }
  const [row] = await db
    .select()
    .from(bodyProfiles)
    .where(eq(bodyProfiles.userId, userId));
  const currentWeight = await currentWeightOf(db, userId);
  return {
    profile: row === undefined ? null : profileViewOf(row),
    currentWeight,
    staleWeight:
      currentWeight !== null && isStaleWeight(currentWeight.date, today)
        ? { since: currentWeight.date }
        : null,
  };
}

/** 몸 정보 줄의 목표 칸: 목표가 그대로면 정한 날·목표 몸무게·목표 날짜를 두고, 바뀌었거나 끝났으면 오늘 새로 정한다. */
function goalColumnsOf(
  input: BodyProfileInput,
  existing: BodyProfileRow | undefined,
  today: string,
): Pick<
  BodyProfileRow,
  | "goalKind"
  | "goalAmountKg"
  | "goalWeeks"
  | "goalSetOn"
  | "goalTargetWeightKg"
  | "goalTargetDate"
> {
  const { goal } = input;
  const amountKg = goal.kind === "maintain" ? null : goal.amountKg;
  const weeks = goal.kind === "maintain" ? null : goal.weeks;
  const sameGoal =
    existing !== undefined &&
    existing.goalKind === goal.kind &&
    existing.goalAmountKg === amountKg &&
    existing.goalWeeks === weeks;
  if (sameGoal) {
    const kept = {
      goalKind: existing.goalKind,
      goalAmountKg: existing.goalAmountKg,
      goalWeeks: existing.goalWeeks,
      goalSetOn: existing.goalSetOn,
      goalTargetWeightKg: existing.goalTargetWeightKg,
      goalTargetDate: existing.goalTargetDate,
    };
    const finished =
      existing.goalKind !== "maintain" &&
      existing.goalTargetWeightKg !== null &&
      existing.goalTargetDate !== null &&
      isGoalFinished(
        {
          kind: existing.goalKind,
          targetWeightKg: existing.goalTargetWeightKg,
          targetDate: existing.goalTargetDate,
        },
        input.weightKg,
        today,
      );
    if (!finished) return kept;
  }
  if (goal.kind === "maintain") {
    return {
      goalKind: "maintain",
      goalAmountKg: null,
      goalWeeks: null,
      goalSetOn: today,
      goalTargetWeightKg: null,
      goalTargetDate: null,
    };
  }
  const target = goalTargetOf(goal, input.weightKg, today);
  return {
    goalKind: goal.kind,
    goalAmountKg: goal.amountKg,
    goalWeeks: goal.weeks,
    goalSetOn: today,
    goalTargetWeightKg: target.targetWeightKg,
    goalTargetDate: target.targetDate,
  };
}

/** 넣은 기초대사량 칸: 값·잰 날이 그대로면 그때의 몸무게를 두고, 넣거나 고쳤으면 지금 몸무게(이번에 넣은 몸무게)를 남긴다 (2.5 ⑤). */
function bmrColumnsOf(
  input: BodyProfileInput,
  existing: BodyProfileRow | undefined,
): Pick<BodyProfileRow, "bmrKcal" | "bmrMeasuredOn" | "bmrWeightKg"> {
  if (input.bmr === null) {
    return { bmrKcal: null, bmrMeasuredOn: null, bmrWeightKg: null };
  }
  const unchanged =
    existing !== undefined &&
    existing.bmrKcal === input.bmr.kcal &&
    existing.bmrMeasuredOn === input.bmr.measuredOn &&
    existing.bmrWeightKg !== null;
  return {
    bmrKcal: input.bmr.kcal,
    bmrMeasuredOn: input.bmr.measuredOn,
    bmrWeightKg: unchanged ? existing.bmrWeightKg : input.weightKg,
  };
}

/**
 * `PUT /api/body-profile` (B3-41 1·2·3·8번). 몸 정보 한 줄을 쓰고, 오늘(한국 날짜) 몸무게 기록을 직접으로 쓴다.
 * - 오늘 줄이 건강 앱 줄이면 직접으로 바뀐다(체지방률은 지워진다). 골격근량을 보내지 않으면 오늘 줄의 골격근량을 그대로 둔다.
 * - 키 출처: 앱이 heightSource "health"(건강 앱에서 채운 그대로)를 보내면 건강 앱, 아니면 직접 (331행).
 * - 목표: 양·기간·종류가 저장된 것과 같고 그 목표가 아직 끝나지 않았으면 정한 날·목표 몸무게·목표 날짜를 그대로 둔다.
 *   바뀌었거나 끝났으면(목표 날짜가 오늘·지남, 목표 몸무게에 닿음) 오늘 이 몸무게로 새로 정한다 (Q-T3-6 A).
 * - 넣은 기초대사량: 값이나 잰 날이 바뀌면 그때의 몸무게로 이번 몸무게를 남긴다.
 */
export async function saveBodyProfile(
  userId: UserId,
  input: unknown,
  today: string,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<SaveBodyProfileResult> {
  return db.transaction(async (tx): Promise<SaveBodyProfileResult> => {
    await lockBodyWrites(tx, userId);
    if (!(await hasValidBodyConsent(userId, "body_storage", tx))) {
      return { ok: false, reason: "body_consent_required" };
    }
    const parsed = parseBodyProfileInput(input, today);
    if (!parsed.ok) {
      return { ok: false, reason: "invalid_input", errors: parsed.errors };
    }
    const value = parsed.value;
    const [existing] = await tx
      .select()
      .from(bodyProfiles)
      .where(eq(bodyProfiles.userId, userId));

    const columns = {
      birthYear: value.birthYear,
      sex: value.sex,
      heightCm: value.heightCm,
      heightSource: value.heightSource,
      activity: value.activity,
      strengthTraining: value.strengthTraining,
      ...goalColumnsOf(value, existing, today),
      ...bmrColumnsOf(value, existing),
      updatedAt: now,
    };
    await tx
      .insert(bodyProfiles)
      .values({ userId, ...columns, createdAt: now })
      .onConflictDoUpdate({ target: bodyProfiles.userId, set: columns });

    await tx
      .insert(weightRecords)
      .values({
        userId,
        date: today,
        weightKg: value.weightKg,
        skeletalMuscleKg: value.skeletalMuscleKg,
        bodyFatPct: null,
        source: "manual",
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [weightRecords.userId, weightRecords.date],
        set: {
          weightKg: value.weightKg,
          // 건강 앱 줄에는 골격근량이 없으므로 그대로 두기는 직접 줄의 값만 남긴다.
          skeletalMuscleKg: sql`coalesce(excluded.skeletal_muscle_kg, ${weightRecords.skeletalMuscleKg})`,
          bodyFatPct: null,
          source: "manual",
          updatedAt: now,
        },
      });
    // 그날 직접 넣었으므로 지운 날 표시를 푼다 (B3-65 2번, ★ 팀 기본값 3)
    await clearDeletedWeightDate(tx, userId, today);
    return { ok: true };
  });
}

/** `GET /api/weight-records` (B3-41 4번): 최신순, 줄마다 출처. ① 없음·거둠이면 빈 목록. */
export async function listWeightRecords(
  userId: UserId,
  db: Database = getDb(),
): Promise<WeightRecordView[]> {
  if (!(await hasUnwithdrawnBodyConsent(userId, "body_storage", db))) {
    return [];
  }
  return db
    .select({
      date: weightRecords.date,
      weightKg: weightRecords.weightKg,
      skeletalMuscleKg: weightRecords.skeletalMuscleKg,
      bodyFatPct: weightRecords.bodyFatPct,
      source: weightRecords.source,
    })
    .from(weightRecords)
    .where(eq(weightRecords.userId, userId))
    .orderBy(desc(weightRecords.date));
}

/**
 * `PUT /api/weight-records/{date}` (B3-41 4번): 그날의 몸무게 기록을 직접으로 넣거나 고친다(날짜마다 한 줄, 줄이 늘지 않음).
 * 골격근량은 이 줄에만 있고, 보내지 않으면 없음이다(줄 전체를 고침). 건강 앱 줄이면 직접으로 바뀌고 체지방률은 지워진다
 * (같은 날은 직접이 이김, 8장 N1 ③). 미래 날짜는 date의 future_date.
 */
export async function saveWeightRecord(
  userId: UserId,
  date: string,
  input: unknown,
  today: string,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<SaveWeightRecordResult> {
  return db.transaction(async (tx): Promise<SaveWeightRecordResult> => {
    await lockBodyWrites(tx, userId);
    if (!(await hasValidBodyConsent(userId, "body_storage", tx))) {
      return { ok: false, reason: "body_consent_required" };
    }
    const parsed = parseWeightRecordInput(date, input, today);
    if (!parsed.ok) {
      return { ok: false, reason: "invalid_input", errors: parsed.errors };
    }
    const { weightKg, skeletalMuscleKg } = parsed.value;
    const set = {
      weightKg,
      skeletalMuscleKg,
      bodyFatPct: null,
      source: "manual" as const,
      updatedAt: now,
    };
    await tx
      .insert(weightRecords)
      .values({ userId, date: parsed.value.date, ...set })
      .onConflictDoUpdate({
        target: [weightRecords.userId, weightRecords.date],
        set,
      });
    // 그날 직접 넣었으므로 지운 날 표시를 푼다 (B3-65 2번, ★ 팀 기본값 3). 대화의 몸무게 기록 줄도 이 함수로 저장한다
    await clearDeletedWeightDate(tx, userId, parsed.value.date);
    return { ok: true };
  });
}

/**
 * `DELETE /api/weight-records/{date}` (B3-41 4·5번): 그날의 기록을 지운다. 없어도 ok, 남의 줄은 닿지 않는다. ①을 보지 않는다.
 * 줄을 지웠으면 출처(직접·건강 앱)와 상관없이 그 날을 지운 날로 남긴다(B3-65 1번, design-v3 56.3): 그 날의 건강 앱 값은 다시 저장하지 않는다.
 * 지울 줄이 없었으면 표시도 남기지 않는다.
 */
export async function deleteWeightRecord(
  userId: UserId,
  date: string,
  db: Database = getDb(),
  now: Date = new Date(),
): Promise<{ ok: true }> {
  await db.transaction(async (tx) => {
    await lockBodyWrites(tx, userId);
    const deleted = await tx
      .delete(weightRecords)
      .where(
        and(eq(weightRecords.userId, userId), eq(weightRecords.date, date)),
      )
      .returning({ date: weightRecords.date });
    if (deleted.length > 0) {
      await markDeletedWeightDate(tx, userId, date, now);
    }
  });
  return { ok: true };
}
