/**
 * 건강 앱 값 받기의 입력 검사 (v3 묶음 나 B3-46, docs/api-v3.md 8.5·8.6·8.15, 묶음 나 팀 기본값 8).
 * 순수 함수라 앱이 보내기 전에 나누거나 미리 거르는 데 써도 된다. 저장 여부는 서버(data/health-records.ts)가 정한다.
 *
 * - 본문 `{ rows: [{ date, weightKg?, bodyFatPct? }] }`. 한 번에 400줄까지(HEALTH_ROWS_MAX). 넘으면 묶음 전체 거절(too_many_rows).
 * - 줄마다 검사하고, 틀린 줄만 건너뛴다(skipped). 나머지는 저장한다 (B3-46 3번).
 *   건너뛰는 줄: 객체가 아님, 날짜가 없음·모양이 틀림·미래(한국 날짜), 몸무게·체지방률이 둘 다 없음,
 *   숫자가 아닌 값, 반올림한 뒤 범위 밖, 같은 묶음에서 앞 줄과 날짜가 겹침(앞 줄을 쓴다).
 * - 소수는 첫째 자리로 반올림한 뒤 범위를 본다. 직접 넣은 값과 달리 거절하지 않는다 — 기기가 준 값(lb를 kg로 바꾼 값 등)이다 (330행, api-v3 8.6).
 * - 키(heightCm)는 받지 않는다. 줄에 와도 읽지 않는다 (팀 기본값 8: 키는 서버에 건강 앱 기록으로 두지 않음).
 */
import { BODY_FIELD_LIMITS } from "./body-profile-input.ts";
import { isDateString } from "./date.ts";

/** 한 번에 받는 줄 수. 처음 연결의 365일이 한 번에 들어간다 (330행). */
export const HEALTH_ROWS_MAX = 400;

/** 건강 앱 주소만 받는 본문 크기 (바이트). 400줄 × 약 60바이트 = 약 24 KB에 여유를 둔다 (330행). */
export const HEALTH_BODY_MAX_BYTES = 64 * 1024;

/**
 * 건강 앱 값의 범위. 몸무게는 직접 넣는 값과 같다(공통 용어 "몸 정보 칸 범위").
 * 체지방률(%)은 be가 정했다: 1.0~80.0. 기록만 하고 계산에 쓰지 않으며(팀 기본값 8), 사람의 체지방률은 이 안에 든다.
 * 아래 끝 1.0은 앱이 HealthKit의 비율(0.182)을 %(18.2)로 바꾸지 않고 보낸 값을 걸러 낸다.
 */
export const HEALTH_VALUE_LIMITS = {
  weightKg: BODY_FIELD_LIMITS.weightKg,
  bodyFatPct: { min: 1, max: 80 },
} as const;

/** 검사를 지난 줄. 둘 중 하나 이상은 null이 아니다. */
export type HealthRecordRow = {
  date: string;
  weightKg: number | null;
  bodyFatPct: number | null;
};

export type ParseHealthRowsResult =
  | { ok: true; rows: HealthRecordRow[]; skipped: number }
  | { ok: false; reason: "too_many_rows" };

/** 건강 앱 받기의 결과 (data/health-records.ts saveHealthRecords). body_consent_required는 주소가 403으로 바꾼다. */
export type SaveHealthRecordsResult =
  | {
      ok: true;
      /** 새로 생기거나 값이 바뀐 줄 */
      saved: number;
      /** 같은 값이 이미 있거나, 그날 직접 기록이 있어 바꾸지 않은 줄 */
      unchanged: number;
      /** 검사에서 건너뛴 줄 (범위 밖 등) */
      skipped: number;
    }
  | { ok: false; reason: "body_consent_required" }
  | { ok: false; reason: "too_many_rows" };

/** 값 하나: 비어 있으면 null, 쓸 수 없으면 undefined, 아니면 첫째 자리로 반올림한 값. */
function readValue(
  value: unknown,
  limits: { min: number; max: number },
): number | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  // 10을 곱한 값의 부동소수 오차(74.85 × 10 = 748.4999…)를 먼저 지워, 반올림이 표기대로 되게 한다.
  const rounded = Math.round(Number((value * 10).toFixed(6))) / 10;
  return rounded < limits.min || rounded > limits.max ? undefined : rounded;
}

function readRow(row: unknown, today: string): HealthRecordRow | undefined {
  if (typeof row !== "object" || row === null || Array.isArray(row)) {
    return undefined;
  }
  const { date, weightKg, bodyFatPct } = row as Record<string, unknown>;
  if (!isDateString(date) || date > today) return undefined;
  const weight = readValue(weightKg, HEALTH_VALUE_LIMITS.weightKg);
  const bodyFat = readValue(bodyFatPct, HEALTH_VALUE_LIMITS.bodyFatPct);
  if (weight === undefined || bodyFat === undefined) return undefined;
  if (weight === null && bodyFat === null) return undefined;
  return { date, weightKg: weight, bodyFatPct: bodyFat };
}

/**
 * 건강 앱 줄들을 검사한다. rows는 본문의 `rows` 배열(배열인지는 주소가 먼저 본다), today는 한국 날짜.
 * 400줄을 넘으면 줄을 보지 않고 too_many_rows다.
 */
export function parseHealthRows(
  rows: readonly unknown[],
  today: string,
): ParseHealthRowsResult {
  if (rows.length > HEALTH_ROWS_MAX) {
    return { ok: false, reason: "too_many_rows" };
  }
  const seen = new Set<string>();
  const valid: HealthRecordRow[] = [];
  let skipped = 0;
  for (const row of rows) {
    const read = readRow(row, today);
    if (read === undefined || seen.has(read.date)) {
      skipped += 1;
      continue;
    }
    seen.add(read.date);
    valid.push(read);
  }
  return { ok: true, rows: valid, skipped };
}
