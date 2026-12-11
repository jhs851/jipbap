/**
 * 한 주의 하루 평균 (묶음 바 B3-57, C-12, docs/api-v3.md 16.1). 대화의 "이번 주 단백질 하루 평균"에 서버가 계산한 숫자 하나를 준다.
 *
 * 규칙
 * - 넣는 날: 판정한 날(status met·missed) — 세 끼가 모두 레시피인 날. 앱 하루 상태가 보이는 그날의 합계(kcal, proteinG, carbG, fatG)를 그대로 쓴다.
 * - 빼는 날: 판정 제외 날(외식·스킵·치팅이 하나라도 있는 날). 그 끼니의 실제 양을 몰라 그날 합계가 실제보다 작다.
 *   식단이 없는 주는 평균이 없다(부르는 쪽이 null).
 * - 넣을 날이 하나도 없으면 null (숫자를 만들지 않는다).
 * - 값은 소수 첫째 자리 반올림. 탄수·지방은 넣는 날 중 하나라도 값이 없으면(null) null.
 *
 * 순수 함수다. DB를 읽지 않는다.
 */
import type { DayStatus } from "./day-verdict.ts";

export type AveragedDay = {
  date: string;
  status: DayStatus;
  kcal: number;
  proteinG: number;
  carbG: number | null;
  fatG: number | null;
};

export type WeekDailyAverage = {
  /** 평균에 넣은 날 (판정한 날). */
  countedDays: string[];
  /** 뺀 날 (외식·스킵·치팅이 있는 날). */
  skippedDays: string[];
  kcal: number;
  proteinG: number;
  carbG: number | null;
  fatG: number | null;
};

const roundTo1 = (value: number) => Math.round(value * 10) / 10;

function averageOf(values: readonly number[]): number {
  return roundTo1(
    values.reduce((sum, value) => sum + value, 0) / values.length,
  );
}

function averageOrNull(values: readonly (number | null)[]): number | null {
  return values.every((value): value is number => value !== null)
    ? averageOf(values)
    : null;
}

export function weekDailyAverage(
  days: readonly AveragedDay[],
): WeekDailyAverage | null {
  const counted = days.filter((day) => day.status !== "excluded");
  if (counted.length === 0) return null;
  return {
    countedDays: counted.map((day) => day.date),
    skippedDays: days
      .filter((day) => day.status === "excluded")
      .map((day) => day.date),
    kcal: averageOf(counted.map((day) => day.kcal)),
    proteinG: averageOf(counted.map((day) => day.proteinG)),
    carbG: averageOrNull(counted.map((day) => day.carbG)),
    fatG: averageOrNull(counted.map((day) => day.fatG)),
  };
}
