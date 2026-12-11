/**
 * app/ 아래 몸 정보 테스트(B3-40 동의, B3-41 저장, B3-43 추천, B3-44 대화)가 몸 정보·몸무게 기록을 준비하고 세려고 쓰는 함수.
 * 표에 바로 넣는다: 저장 주소(B3-41)로 만들 수 없는 상태 — 건강 앱 출처 몸무게·체지방률·키(건강 앱 받기 B3-46 전)와 ① 없이 남은 줄 — 를 만들기 위해서다.
 * 직접 넣는 값은 저장 주소로 만들어도 된다. app/ 아래 테스트는 린트 규칙상 db/를 import하지 못해 이 파일이 대신한다.
 * 테스트 파일에서만 쓴다.
 */
import { and, eq } from "drizzle-orm";
import {
  bodyProfiles,
  consentRecords,
  weightRecords,
} from "../../db/schema.ts";
import type { TestDatabase } from "../../db/testing/test-database.ts";

type Db = TestDatabase["db"];

/**
 * 몸 정보 한 줄(1991년생 남, 키 175.3, 감량 5 kg / 13주)과 몸무게 기록 두 줄을 넣는다. 값마다 문맥에서 찾기 쉬운 숫자를 쓴다.
 * - 2026-12-05 직접 75.4 kg
 * - 2026-12-07 latest가 manual이면 직접 74.8 kg·골격근량 33.2 kg, health면 건강 앱 73.6 kg·체지방률 21.7 %
 */
export async function insertBodyInfo(
  db: Db,
  userId: string,
  options: {
    heightSource?: "manual" | "health";
    latest?: "manual" | "health";
  } = {},
): Promise<void> {
  await db.insert(bodyProfiles).values({
    userId,
    birthYear: 1991,
    sex: "male",
    heightCm: 175.3,
    heightSource: options.heightSource ?? "manual",
    activity: "sedentary",
    strengthTraining: true,
    goalKind: "lose",
    goalAmountKg: 5,
    goalWeeks: 13,
    goalSetOn: "2026-12-07",
    goalTargetWeightKg: 70,
    goalTargetDate: "2027-03-08",
  });
  await db.insert(weightRecords).values([
    { userId, date: "2026-12-05", weightKg: 75.4, source: "manual" },
    options.latest === "health"
      ? {
          userId,
          date: "2026-12-07",
          weightKg: 73.6,
          bodyFatPct: 21.7,
          source: "health",
        }
      : {
          userId,
          date: "2026-12-07",
          weightKg: 74.8,
          skeletalMuscleKg: 33.2,
          source: "manual",
        },
  ]);
}

/**
 * 몸 정보 한 줄을 값 그대로 넣는다 (B3-44: 계산 예 가·카·사처럼 정한 값, 건강 앱 출처 키). 빠진 칸은 계산 예 가
 * (1991년생 남, 175.0 cm 직접, 앉아서 지냄, 근력 운동 함, 감량 5 kg / 13주를 2026-12-07에 정함 → 70.0 kg, 2027-03-08)이다.
 */
export async function insertBodyProfileRow(
  db: Db,
  userId: string,
  values: Partial<Omit<typeof bodyProfiles.$inferInsert, "userId">> = {},
): Promise<void> {
  await db.insert(bodyProfiles).values({
    userId,
    birthYear: 1991,
    sex: "male",
    heightCm: 175,
    heightSource: "manual",
    activity: "sedentary",
    strengthTraining: true,
    goalKind: "lose",
    goalAmountKg: 5,
    goalWeeks: 13,
    goalSetOn: "2026-12-07",
    goalTargetWeightKg: 70,
    goalTargetDate: "2027-03-08",
    ...values,
  });
}

/** 몸무게 기록 줄들을 값 그대로 넣는다 (출처·날짜를 정해서, B3-44). */
export async function insertWeightRows(
  db: Db,
  userId: string,
  rows: readonly Omit<typeof weightRecords.$inferInsert, "userId">[],
): Promise<void> {
  await db
    .insert(weightRecords)
    .values(rows.map((row) => ({ ...row, userId })));
}

/**
 * 몸무게 기록 한 날을 표에서 바로 없앤다 (준비용). 지우기 주소(B3-65)와 달리 지운 날 표시를 남기지 않는다.
 * 그 날의 건강 앱 값을 다시 받는 상태를 만들 때 쓴다.
 */
export async function deleteWeightRow(
  db: Db,
  userId: string,
  date: string,
): Promise<void> {
  await db
    .delete(weightRecords)
    .where(and(eq(weightRecords.userId, userId), eq(weightRecords.date, date)));
}

/** 그 사람의 몸 정보 줄 수와 몸무게 기록 줄 수. */
export async function countBodyRows(
  db: Db,
  userId: string,
): Promise<{ profiles: number; weights: number }> {
  return {
    profiles: (
      await db
        .select()
        .from(bodyProfiles)
        .where(eq(bodyProfiles.userId, userId))
    ).length,
    weights: (
      await db
        .select()
        .from(weightRecords)
        .where(eq(weightRecords.userId, userId))
    ).length,
  };
}

/** 그 사람의 AI 첫 사용 동의 줄을 지운다 (AI 동의가 없는 상태 만들기). */
export async function deleteAiConsentRows(db: Db, userId: string) {
  await db
    .delete(consentRecords)
    .where(
      and(eq(consentRecords.userId, userId), eq(consentRecords.kind, "ai")),
    );
}
