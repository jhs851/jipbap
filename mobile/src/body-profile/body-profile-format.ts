/**
 * 몸 정보 화면·입력 화면·추천 기준 화면의 표시용 글자 (docs/design-v3/18-body-profile.md 48.2~48.4, v2 1.13).
 * 날짜는 YYYY-MM-DD 문자열을 잘라서 쓴다 (plan-format과 같은 이유). 목표 계산은 서버와 같은 domain/daily-standard.ts.
 */
import type {
  BodyProfileReadView,
  BodyProfileView,
} from "../../../domain/body-profile.ts";
import {
  BODY_FIELD_LIMITS,
  type BodyFieldErrorCode,
  type BodyProfileField,
  birthYearRangeOf,
} from "../../../domain/body-profile-input.ts";
import {
  ageOf,
  goalTargetOf,
  isGoalFinished,
} from "../../../domain/daily-standard.ts";
import { weekdayOf } from "../../../domain/date.ts";
import { formatNumber, WEEKDAY_SHORT } from "../plan/plan-format";
import {
  ACTIVITY_OPTIONS,
  BMR_NOT_ENTERED,
  GOAL_FOOTER_MAINTAIN,
  GOAL_FOOTER_MISSING,
  GOAL_LABELS,
  LABEL,
  SEX_LABELS,
  STRENGTH_LABELS,
} from "./body-profile-messages";

/** `12.1(월)`, 올해가 아니면 `2027.3.8(월)` (v2 1.13 하루 표기) */
export function formatBodyDate(date: string, today: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const label = `${month}.${day}(${WEEKDAY_SHORT[weekdayOf(date)]})`;
  return date.slice(0, 4) === today.slice(0, 4) ? label : `${year}.${label}`;
}

/** 몸무게·키·양: 소수 첫째 자리 (`75.0`) */
export function formatTenths(value: number): string {
  return value.toFixed(1);
}

/** 칼로리·기초대사량: 정수로 반올림하고 세 자리마다 쉼표. 음수도 그대로 (`-190`, 계산 예 사) */
export function formatKcal(value: number): string {
  const rounded = Math.round(value);
  return rounded < 0 ? `-${formatNumber(-rounded)}` : formatNumber(rounded);
}

/** 지금 기준 칸의 값 (`1,800 kcal · 단백질 150 g`, 48.2 1번) */
export function formatStandard(kcal: number, proteinG: number): string {
  return `${formatKcal(kcal)} kcal · 단백질 ${proteinG} g`;
}

export type ProfileRow = {
  label: string;
  value: string;
  /** 늘 라벨 아래로 쌓는 칸 (감량·증량 목표, 48.2) */
  stacked?: boolean;
};

/** 감량·증량 목표의 줄 셋 (48.2): `감량 5.0 kg · 13주` / `2027.3.8(월)까지 70.0 kg` / `12.7(월)에 정함` */
function goalValueOf(profile: BodyProfileView, today: string): string {
  const { goalKind, goalAmountKg, goalWeeks } = profile;
  if (
    goalKind === "maintain" ||
    goalAmountKg === null ||
    goalWeeks === null ||
    profile.goalTargetDate === null ||
    profile.goalTargetWeightKg === null
  ) {
    return GOAL_LABELS.maintain;
  }
  return `${GOAL_LABELS[goalKind]} ${formatTenths(goalAmountKg)} kg · ${goalWeeks}주\n${formatBodyDate(profile.goalTargetDate, today)}까지 ${formatTenths(profile.goalTargetWeightKg)} kg\n${formatBodyDate(profile.goalSetOn, today)}에 정함`;
}

/** 저장된 목표가 끝났는가 (48.2 2번: 목표 날짜가 오늘·지남, 목표 몸무게에 닿음) */
export function savedGoalFinished(
  profile: BodyProfileView,
  currentWeightKg: number | null,
  today: string,
): boolean {
  if (
    profile.goalKind === "maintain" ||
    profile.goalTargetDate === null ||
    profile.goalTargetWeightKg === null ||
    currentWeightKg === null
  ) {
    return false;
  }
  return isGoalFinished(
    {
      kind: profile.goalKind,
      targetWeightKg: profile.goalTargetWeightKg,
      targetDate: profile.goalTargetDate,
    },
    currentWeightKg,
    today,
  );
}

/** 몸 정보 묶음의 보기 칸 (48.2 2번 표). 없는 칸은 빠진다 */
export function profileRowsOf(
  profile: BodyProfileView,
  today: string,
): ProfileRow[] {
  const rows: ProfileRow[] = [
    {
      label: LABEL.birthYear,
      value: `${profile.birthYear}년 (${ageOf(profile.birthYear, today)}세)`,
    },
    {
      label: LABEL.bmr,
      value:
        profile.bmrKcal === null || profile.bmrMeasuredOn === null
          ? BMR_NOT_ENTERED
          : `${formatKcal(profile.bmrKcal)} kcal · ${formatBodyDate(profile.bmrMeasuredOn, today)} 잰 값`,
    },
  ];
  if (profile.sex !== null) {
    rows.push({ label: LABEL.sex, value: SEX_LABELS[profile.sex] });
  }
  if (profile.heightCm !== null) {
    rows.push({
      label: LABEL.height,
      value:
        profile.heightSource === "health"
          ? `${formatTenths(profile.heightCm)} cm · 건강 앱`
          : `${formatTenths(profile.heightCm)} cm`,
    });
  }
  const activity = ACTIVITY_OPTIONS.find(
    (option) => option.value === profile.activity,
  );
  rows.push(
    { label: LABEL.activity, value: activity?.title ?? "" },
    {
      label: LABEL.strength,
      value: profile.strengthTraining
        ? STRENGTH_LABELS.yes
        : STRENGTH_LABELS.no,
    },
    {
      label: LABEL.goal,
      value: goalValueOf(profile, today),
      stacked: profile.goalKind !== "maintain",
    },
  );
  return rows;
}

/** 지금 몸무게 칸 (48.2 3번, 51.6): 값 `73.4 kg`, 날짜·출처 `12.5(토) · 건강 앱` */
export function currentWeightOf(
  read: BodyProfileReadView,
  today: string,
): { weight: string; detail: string } | null {
  const current = read.currentWeight;
  if (current === null) return null;
  return {
    weight: `${formatTenths(current.weightKg)} kg`,
    detail: `${formatBodyDate(current.date, today)} · ${current.source === "health" ? "건강 앱" : "직접"}`,
  };
}

/** 입력 화면 목표 꼬리말에 쓰는 값 (48.3 "목표 꼬리말") */
export type GoalFooterInput = {
  kind: "maintain" | "lose" | "gain" | null;
  /** 입력 칸의 글자 (범위 안의 숫자일 때만 계산에 쓴다) */
  weightKg: string;
  amountKg: string;
  weeks: string;
  saved: BodyProfileView | null;
  today: string;
};

function inRange(
  text: string,
  limits: { min: number; max: number },
  integer: boolean,
): number | null {
  if (text === "") return null;
  const value = Number(text);
  if (!Number.isFinite(value)) return null;
  if (integer && !Number.isInteger(value)) return null;
  return value >= limits.min && value <= limits.max ? value : null;
}

/** 한 주 양: 양 ÷ 기간, 소수 둘째 자리에서 반올림 (`0.38`) */
function weeklyOf(amountKg: number, weeks: number): string {
  return String(Math.round((amountKg / weeks) * 100) / 100);
}

/** 목표 꼬리말 (48.3 표). 유지가 아니고 아무것도 고르지 않았으면 null (꼬리말 없음) */
export function goalFooterOf(input: GoalFooterInput): string | null {
  const { kind, saved, today } = input;
  if (kind === null) return null;
  if (kind === "maintain") return GOAL_FOOTER_MAINTAIN;
  const weight = inRange(input.weightKg, BODY_FIELD_LIMITS.weightKg, false);
  const amount = inRange(input.amountKg, BODY_FIELD_LIMITS.goalAmountKg, false);
  const weeks = inRange(input.weeks, BODY_FIELD_LIMITS.goalWeeks, true);
  if (weight === null || amount === null || weeks === null) {
    return GOAL_FOOTER_MISSING;
  }
  const fresh = goalTargetOf({ kind, amountKg: amount, weeks }, weight, today);
  const freshText = `${formatBodyDate(fresh.targetDate, today)}까지 ${formatTenths(fresh.targetWeightKg)} kg`;
  const same =
    saved !== null &&
    saved.goalKind === kind &&
    saved.goalAmountKg === amount &&
    saved.goalWeeks === weeks &&
    saved.goalTargetDate !== null &&
    saved.goalTargetWeightKg !== null;
  if (!same) {
    return `${freshText} (한 주에 약 ${weeklyOf(amount, weeks)} kg)`;
  }
  if (savedGoalFinished(saved, weight, today)) {
    return `지난 목표는 끝났습니다. 저장하면 오늘부터 다시 정합니다: ${freshText}`;
  }
  return `지금 목표: ${formatBodyDate(saved.goalTargetDate as string, today)}까지 ${formatTenths(saved.goalTargetWeightKg as number)} kg (${formatBodyDate(saved.goalSetOn, today)}에 정함). 양이나 기간을 바꾸면 오늘부터 다시 정합니다.`;
}

/** 칸 아래 오류 문구 (48.3 표). 모르는 칸·코드는 "이 항목을 확인해 주세요." */
export function fieldErrorText(
  field: BodyProfileField,
  code: BodyFieldErrorCode,
  context: { today: string; goalKind: "lose" | "gain" | "maintain" | null },
): string {
  const range = birthYearRangeOf(context.today);
  const amountVerb = context.goalKind === "gain" ? "늘리고" : "빼고";
  const table: Partial<
    Record<BodyProfileField, Partial<Record<BodyFieldErrorCode, string>>>
  > = {
    birthYear: {
      required: "태어난 해를 넣어 주세요.",
      invalid: "태어난 해는 숫자 네 자리로 넣어 주세요.",
      out_of_range: `태어난 해는 ${range.min}~${range.max}년 사이로 넣어 주세요.`,
      too_precise: "태어난 해는 숫자 네 자리로 넣어 주세요.",
    },
    sex: {
      required: "계산에 쓸 성별을 골라 주세요.",
      invalid: "계산에 쓸 성별을 골라 주세요.",
    },
    heightCm: {
      required: "키를 넣어 주세요.",
      invalid: "키는 숫자로 넣어 주세요.",
      out_of_range: "키는 100.0~250.0 cm 사이로 넣어 주세요.",
      too_precise: "키는 소수 첫째 자리까지 넣어 주세요.",
    },
    weightKg: {
      required: "오늘 몸무게를 넣어 주세요.",
      invalid: "몸무게는 숫자로 넣어 주세요.",
      out_of_range: "몸무게는 30.0~300.0 kg 사이로 넣어 주세요.",
      too_precise: "몸무게는 소수 첫째 자리까지 넣어 주세요.",
    },
    skeletalMuscleKg: {
      invalid: "골격근량은 숫자로 넣어 주세요.",
      out_of_range: "골격근량은 5.0~100.0 kg 사이로 넣어 주세요.",
      too_precise: "골격근량은 소수 첫째 자리까지 넣어 주세요.",
    },
    bmrKcal: {
      required: "기초대사량을 넣거나 잰 날을 지워 주세요.",
      invalid: "기초대사량은 숫자로 넣어 주세요.",
      out_of_range: "기초대사량은 500~4,000 kcal 사이로 넣어 주세요.",
      too_precise: "기초대사량은 정수로 넣어 주세요.",
    },
    bmrMeasuredOn: {
      required: "기초대사량을 잰 날을 골라 주세요.",
      invalid: "잰 날을 다시 골라 주세요.",
      future_date: "잰 날은 오늘이나 그 전이어야 합니다.",
    },
    activity: {
      required: "활동량을 골라 주세요.",
      invalid: "활동량을 골라 주세요.",
    },
    strengthTraining: {
      required: "근력 운동을 하는지 골라 주세요.",
      invalid: "근력 운동을 하는지 골라 주세요.",
    },
    goalKind: {
      required: "목표를 골라 주세요.",
      invalid: "목표를 골라 주세요.",
    },
    goalAmountKg: {
      // 목표 종류를 모르면(대화 목록 사유처럼 줄이 없음) 동사 없이 (design-v3 50.4·50.3, 50.12 고칠 것 2)
      required:
        context.goalKind === null || context.goalKind === "maintain"
          ? "목표의 양을 넣어 주세요."
          : `${amountVerb} 싶은 양을 넣어 주세요.`,
      invalid: "양은 숫자로 넣어 주세요.",
      out_of_range: "양은 0.5~50.0 kg 사이로 넣어 주세요.",
      too_precise: "양은 소수 첫째 자리까지 넣어 주세요.",
    },
    goalWeeks: {
      required: "기간을 넣어 주세요.",
      invalid: "기간은 숫자로 넣어 주세요.",
      out_of_range: "기간은 1~104주 사이로 넣어 주세요.",
      too_precise: "기간은 주 단위 정수로 넣어 주세요.",
    },
  };
  return table[field]?.[code] ?? "이 항목을 확인해 주세요.";
}

/**
 * 입력 화면 몸무게 칸 아래 둘째 줄 (48.3 "몸무게 칸"): 오늘 건강 앱 기록이면 바뀌는 것을 알리고,
 * 지금 몸무게가 오늘이 아니면 마지막 기록. 오늘 직접 기록이거나 기록이 없으면 null.
 */
export function weightSecondNoteOf(
  read: BodyProfileReadView | null,
  today: string,
): string | null {
  const current = read?.currentWeight ?? null;
  if (current === null) return null;
  const kg = formatTenths(current.weightKg);
  if (current.date === today) {
    return current.source === "health"
      ? `오늘 건강 앱 기록 ${kg} kg이 있습니다. 저장하면 넣은 값이 오늘의 직접 기록이 되고, 이 날의 건강 앱 값과 체지방률은 지워집니다.`
      : null;
  }
  const detail = currentWeightOf(read as BodyProfileReadView, today)?.detail;
  return `마지막 기록: ${kg} kg · ${detail}`;
}
