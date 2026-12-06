/**
 * 몸 정보·몸무게 기록 저장의 입력 검사 (v3 묶음 나 B3-41 1·2·4번, docs/api-v3.md 8.5·8.6, 묶음 나 공통 용어 "몸 정보 칸 범위").
 * 순수 함수라 앱이 미리 검사하는 데 써도 된다. 저장 여부는 서버(data/body-profile.ts)가 정한다.
 *
 * - 칸 범위(팀 기본값, po): 태어난 해 올해−100 ~ 올해−14 · 키 100.0~250.0 · 몸무게 30.0~300.0 · 기초대사량 500~4,000, 잰 날은 오늘 또는 그 전 ·
 *   골격근량 5.0~100.0 · 목표 양 0.5~50.0 · 기간 1~104주. 경계값은 저장된다.
 * - 소수는 첫째 자리까지. 직접 넣은 값의 소수 둘째 자리는 거절(too_precise)하고, 서버가 반올림해 저장하지 않는다 (330행, api-v3 8.6).
 *   정수 칸(태어난 해·기초대사량·기간)에 소수가 오면 같은 too_precise다.
 * - 기초대사량이 없으면 계산용 성별·키가 꼭 있어야 하고, 있으면 없어도 된다 (2.5 ⑥). 기초대사량과 잰 날은 함께 온다.
 * - 목표가 감량·증량이면 양·기간이 꼭 있어야 하고, 유지면 양·기간을 읽지 않는다.
 * - 오류는 칸마다 하나: `{ field, code }`. 본문의 숫자는 JSON 숫자만 받는다(글자 "75.0"은 invalid).
 */
import {
  BODY_ACTIVITIES,
  BODY_GOAL_KINDS,
  BODY_SEXES,
  BODY_VALUE_SOURCES,
  type BodyActivity,
  type BodyGoalKind,
  type BodySex,
  type BodyValueSource,
} from "./body-profile.ts";
import { isDateString } from "./date.ts";

/** 칸 범위 (공통 용어 "몸 정보 칸 범위"). 태어난 해는 올해에 따라 바뀌어 birthYearRangeOf로 낸다. */
export const BODY_FIELD_LIMITS = {
  heightCm: { min: 100, max: 250 },
  weightKg: { min: 30, max: 300 },
  bmrKcal: { min: 500, max: 4000 },
  skeletalMuscleKg: { min: 5, max: 100 },
  goalAmountKg: { min: 0.5, max: 50 },
  goalWeeks: { min: 1, max: 104 },
} as const;

/** 태어난 해의 범위: 올해(한국 날짜) − 100 ~ 올해 − 14. 2026년이면 1926~2012. */
export function birthYearRangeOf(today: string): { min: number; max: number } {
  const year = Number(today.slice(0, 4));
  return { min: year - 100, max: year - 14 };
}

/**
 * 칸 오류 코드 (api-v3 8.6).
 * - required: 비어 있음 (조건부 필수 포함)
 * - invalid: 모양이 틀림 (숫자가 아님, 고를 수 없는 값, 날짜가 아님)
 * - out_of_range: 범위 밖
 * - too_precise: 소수 둘째 자리 이하가 있음 (정수 칸은 소수가 있음)
 * - future_date: 오늘보다 뒤의 날짜
 */
export const BODY_FIELD_ERROR_CODES = [
  "required",
  "invalid",
  "out_of_range",
  "too_precise",
  "future_date",
] as const;
export type BodyFieldErrorCode = (typeof BODY_FIELD_ERROR_CODES)[number];

/** 몸 정보 저장(`PUT /api/body-profile`) 본문의 칸. */
export type BodyProfileField =
  | "birthYear"
  | "sex"
  | "heightCm"
  | "heightSource"
  | "weightKg"
  | "skeletalMuscleKg"
  | "bmrKcal"
  | "bmrMeasuredOn"
  | "activity"
  | "strengthTraining"
  | "goalKind"
  | "goalAmountKg"
  | "goalWeeks";

/** 몸무게 기록 저장(`PUT /api/weight-records/{date}`)의 칸. date는 주소의 날짜다. */
export type WeightRecordField = "date" | "weightKg" | "skeletalMuscleKg";

export type BodyFieldError<Field extends string> = {
  field: Field;
  code: BodyFieldErrorCode;
};

/** 검사를 통과한 몸 정보. 유지면 goal에 양·기간이 없다. */
export type BodyProfileInput = {
  birthYear: number;
  sex: BodySex | null;
  heightCm: number | null;
  /** 키가 있을 때만 값이 있다. 앱이 보내지 않으면 직접(manual). */
  heightSource: BodyValueSource | null;
  weightKg: number;
  skeletalMuscleKg: number | null;
  bmr: { kcal: number; measuredOn: string } | null;
  activity: BodyActivity;
  strengthTraining: boolean;
  goal:
    | { kind: "maintain" }
    | {
        kind: Exclude<BodyGoalKind, "maintain">;
        amountKg: number;
        weeks: number;
      };
};

export type WeightRecordInput = {
  date: string;
  weightKg: number;
  skeletalMuscleKg: number | null;
};

export type ParseResult<Value, Field extends string> =
  | { ok: true; value: Value }
  | { ok: false; errors: BodyFieldError<Field>[] };

/** 몸 정보 저장의 결과 (data/body-profile.ts saveBodyProfile). body_consent_required는 주소가 403으로 바꾼다. */
export type SaveBodyProfileResult =
  | { ok: true }
  | { ok: false; reason: "body_consent_required" }
  | {
      ok: false;
      reason: "invalid_input";
      errors: BodyFieldError<BodyProfileField>[];
    };

/** 몸무게 기록 넣기·고치기의 결과 (data/body-profile.ts saveWeightRecord). */
export type SaveWeightRecordResult =
  | { ok: true }
  | { ok: false; reason: "body_consent_required" }
  | {
      ok: false;
      reason: "invalid_input";
      errors: BodyFieldError<WeightRecordField>[];
    };

type Limits = { min: number; max: number };

/** 소수 첫째 자리까지인가. 부동소수 표기 오차(175.3 × 10 = 1753.0000000000002)는 받아들인다. */
function hasAtMostOneDecimal(value: number): boolean {
  const scaled = value * 10;
  return Math.abs(scaled - Math.round(scaled)) < 1e-6;
}

/** 칸 하나를 읽는 도구. 오류를 모으고, 읽은 값을 돌려준다(오류면 undefined). */
class FieldReader<Field extends string> {
  readonly errors: BodyFieldError<Field>[] = [];
  private readonly body: Record<string, unknown>;
  constructor(body: Record<string, unknown>) {
    this.body = body;
  }

  private fail(field: Field, code: BodyFieldErrorCode): undefined {
    this.errors.push({ field, code });
    return undefined;
  }

  /** 비어 있음(undefined·null)인가. */
  isEmpty(field: Field): boolean {
    const value = this.body[field];
    return value === undefined || value === null;
  }

  /** 숫자 칸. scale은 "one_decimal" 또는 "integer". required가 false면 비어 있을 때 null. */
  number(
    field: Field,
    limits: Limits,
    scale: "one_decimal" | "integer",
    required: boolean,
  ): number | null | undefined {
    const value = this.body[field];
    if (value === undefined || value === null) {
      return required ? this.fail(field, "required") : null;
    }
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return this.fail(field, "invalid");
    }
    const precise =
      scale === "integer"
        ? Number.isInteger(value)
        : hasAtMostOneDecimal(value);
    if (!precise) return this.fail(field, "too_precise");
    if (value < limits.min || value > limits.max) {
      return this.fail(field, "out_of_range");
    }
    return scale === "integer" ? value : Math.round(value * 10) / 10;
  }

  /** 고르는 칸. required가 false면 비어 있을 때 null. */
  choice<Value extends string>(
    field: Field,
    choices: readonly Value[],
    required: boolean,
  ): Value | null | undefined {
    const value = this.body[field];
    if (value === undefined || value === null) {
      return required ? this.fail(field, "required") : null;
    }
    const found = choices.find((choice) => choice === value);
    return found ?? this.fail(field, "invalid");
  }

  boolean(field: Field): boolean | undefined {
    const value = this.body[field];
    if (value === undefined || value === null) {
      return this.fail(field, "required");
    }
    return typeof value === "boolean" ? value : this.fail(field, "invalid");
  }

  /** 날짜 칸(오늘 또는 그 전). */
  pastDate(field: Field, today: string): string | undefined {
    const value = this.body[field];
    if (value === undefined || value === null) {
      return this.fail(field, "required");
    }
    if (!isDateString(value)) return this.fail(field, "invalid");
    return value > today ? this.fail(field, "future_date") : value;
  }
}

function asRecord(input: unknown): Record<string, unknown> {
  return typeof input === "object" && input !== null && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : {};
}

/**
 * 몸 정보 저장 본문을 검사한다 (B3-41 1·2번). today는 한국 날짜(태어난 해 범위, 기초대사량 잰 날).
 * 본문: `{ birthYear, sex?, heightCm?, heightSource?, weightKg, skeletalMuscleKg?, bmrKcal?, bmrMeasuredOn?, activity, strengthTraining,
 * goalKind, goalAmountKg?, goalWeeks? }`.
 */
export function parseBodyProfileInput(
  input: unknown,
  today: string,
): ParseResult<BodyProfileInput, BodyProfileField> {
  const read = new FieldReader<BodyProfileField>(asRecord(input));
  const L = BODY_FIELD_LIMITS;

  const birthYear = read.number(
    "birthYear",
    birthYearRangeOf(today),
    "integer",
    true,
  );
  const weightKg = read.number("weightKg", L.weightKg, "one_decimal", true);
  const skeletalMuscleKg = read.number(
    "skeletalMuscleKg",
    L.skeletalMuscleKg,
    "one_decimal",
    false,
  );

  // 기초대사량과 잰 날은 함께 온다. 하나만 오면 빠진 쪽이 required.
  const hasBmr = !read.isEmpty("bmrKcal") || !read.isEmpty("bmrMeasuredOn");
  const bmrKcal = hasBmr
    ? read.number("bmrKcal", L.bmrKcal, "integer", true)
    : null;
  const bmrMeasuredOn = hasBmr ? read.pastDate("bmrMeasuredOn", today) : null;

  // 기초대사량이 없으면 성별·키가 꼭 있어야 한다 (2.5 ⑥).
  const sex = read.choice("sex", BODY_SEXES, !hasBmr);
  const heightCm = read.number("heightCm", L.heightCm, "one_decimal", !hasBmr);
  const heightSource = read.choice("heightSource", BODY_VALUE_SOURCES, false);

  const activity = read.choice("activity", BODY_ACTIVITIES, true);
  const strengthTraining = read.boolean("strengthTraining");
  const goalKind = read.choice("goalKind", BODY_GOAL_KINDS, true);
  const losingOrGaining = goalKind === "lose" || goalKind === "gain";
  const goalAmountKg = losingOrGaining
    ? read.number("goalAmountKg", L.goalAmountKg, "one_decimal", true)
    : null;
  const goalWeeks = losingOrGaining
    ? read.number("goalWeeks", L.goalWeeks, "integer", true)
    : null;

  if (read.errors.length > 0) return { ok: false, errors: read.errors };
  if (
    birthYear == null ||
    weightKg == null ||
    activity == null ||
    strengthTraining === undefined ||
    goalKind == null ||
    sex === undefined ||
    heightCm === undefined ||
    heightSource === undefined ||
    skeletalMuscleKg === undefined ||
    bmrKcal === undefined ||
    bmrMeasuredOn === undefined
  ) {
    throw new Error("몸 정보 검사: 오류 없이 빈 값이 남았다");
  }

  return {
    ok: true,
    value: {
      birthYear,
      sex,
      heightCm,
      heightSource: heightCm === null ? null : (heightSource ?? "manual"),
      weightKg,
      skeletalMuscleKg,
      bmr:
        bmrKcal === null || bmrMeasuredOn === null
          ? null
          : { kcal: bmrKcal, measuredOn: bmrMeasuredOn },
      activity,
      strengthTraining,
      goal:
        goalKind === "maintain" || goalAmountKg == null || goalWeeks == null
          ? { kind: "maintain" }
          : { kind: goalKind, amountKg: goalAmountKg, weeks: goalWeeks },
    },
  };
}

/**
 * 몸무게 기록 한 줄을 검사한다 (B3-41 4번). date는 주소의 날짜(모양은 주소에서 이미 검사), today는 한국 날짜.
 * 본문: `{ weightKg, skeletalMuscleKg? }`. 미래 날짜는 date의 future_date.
 */
export function parseWeightRecordInput(
  date: string,
  input: unknown,
  today: string,
): ParseResult<WeightRecordInput, WeightRecordField> {
  const read = new FieldReader<WeightRecordField>({
    ...asRecord(input),
    date,
  });
  const checkedDate = read.pastDate("date", today);
  const weightKg = read.number(
    "weightKg",
    BODY_FIELD_LIMITS.weightKg,
    "one_decimal",
    true,
  );
  const skeletalMuscleKg = read.number(
    "skeletalMuscleKg",
    BODY_FIELD_LIMITS.skeletalMuscleKg,
    "one_decimal",
    false,
  );
  if (read.errors.length > 0) return { ok: false, errors: read.errors };
  if (
    checkedDate === undefined ||
    weightKg == null ||
    skeletalMuscleKg === undefined
  ) {
    throw new Error("몸무게 기록 검사: 오류 없이 빈 값이 남았다");
  }
  return {
    ok: true,
    value: { date: checkedDate, weightKg, skeletalMuscleKg },
  };
}
