/**
 * 건강 앱 값을 `POST /api/weight-records/health`의 줄로 (api-v3 8.15, 묶음 나 팀 기본값 8).
 * - 날짜는 한국 날짜 (서버의 "오늘"과 같은 기준). 날짜마다 그날 마지막 값 하나
 * - 체지방률은 HealthKit 비율(0.182)을 %(18.2)로. 반올림·범위는 서버가 본다 (8.15: 첫째 자리 반올림 뒤 범위, 틀린 줄은 skipped)
 * - 400줄씩 나눈다 (HEALTH_ROWS_MAX)
 */
import {
  HEALTH_ROWS_MAX,
  type HealthRecordRow,
} from "../../../domain/health-records-input.ts";
import { todayInKorea } from "../../../domain/today.ts";
import type { HealthSample } from "./health-kit";

/** 날짜마다 그날 가장 늦은 값 */
function lastPerDay(
  samples: readonly HealthSample[],
): Map<string, HealthSample> {
  const byDay = new Map<string, HealthSample>();
  for (const sample of samples) {
    const day = todayInKorea(sample.at);
    const kept = byDay.get(day);
    if (kept === undefined || sample.at.getTime() >= kept.at.getTime()) {
      byDay.set(day, sample);
    }
  }
  return byDay;
}

/** 값을 받은 날 (이번에 새로 들어온 값의 날짜들) */
export function daysOf(samples: readonly HealthSample[]): Set<string> {
  return new Set(samples.map((sample) => todayInKorea(sample.at)));
}

/**
 * 보낼 줄. `days`가 있으면 그 날짜만 (새 값이 들어온 날만 다시 보낸다). 날짜 오래된 것부터.
 * 몸무게·체지방률 중 그날 값이 있는 칸만 넣는다 (서버는 온 칸만 바꾼다, 8.15).
 */
export function rowsOf(
  weights: readonly HealthSample[],
  fats: readonly HealthSample[],
  days: ReadonlySet<string> | null,
): HealthRecordRow[] {
  const weightByDay = lastPerDay(weights);
  const fatByDay = lastPerDay(fats);
  const all = new Set([...weightByDay.keys(), ...fatByDay.keys()]);
  return [...all]
    .filter((day) => days === null || days.has(day))
    .sort()
    .map((date) => ({
      date,
      weightKg: weightByDay.get(date)?.value ?? null,
      bodyFatPct: percentOf(fatByDay.get(date)?.value),
    }));
}

function percentOf(ratio: number | undefined): number | null {
  if (ratio === undefined) return null;
  // 0.182 * 100 = 18.200000000000003 같은 꼬리를 떼어 둔다 (서버가 다시 첫째 자리로 반올림한다)
  return Math.round(ratio * 1000) / 10;
}

export function chunksOf<T>(rows: readonly T[]): T[][] {
  const chunks: T[][] = [];
  for (let at = 0; at < rows.length; at += HEALTH_ROWS_MAX) {
    chunks.push(rows.slice(at, at + HEALTH_ROWS_MAX));
  }
  return chunks;
}
