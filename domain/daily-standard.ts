/**
 * 하루 기준 계산 (v3 묶음 나 B3-42, docs/v3-plan.md 2.5, docs/tickets-v3.md 묶음 나 "계산 예"). 순수 함수다:
 * AI·DB·시계를 부르지 않는다. 오늘(한국 날짜)은 인자로 받는다 (B3-42 8번). 화면의 추천·다시 계산(B3-43)과 대화의 몸 정보 도구(B3-44)가 이 함수 하나를 쓴다.
 *
 * 식 (2.5):
 * - 기초대사량: 넣은 값이 있으면 그것(318행), 없으면 Mifflin-St Jeor — 남 10w + 6.25h − 5a + 5, 여 … − 161.
 * - 하루 쓰는 칼로리 = 기초대사량 × 활동 계수 1.53 / 1.76 / 2.25 (Q-V3-29 A, 324행).
 * - 하루 칼로리 = 하루 쓰는 칼로리 ∓ (남은 양 kg × 7,700 ÷ 남은 날). 감량이면 빼고 증량이면 더한다. 10 kcal 단위로 반올림.
 *   목표는 정한 날 "목표 몸무게·목표 날짜"로 바꿔 두고(goalTargetOf), 계산은 늘 지금 몸무게와 오늘에서 남은 양·남은 날로 한다(Q-T3-6 A, 327행).
 *   처음 추천은 남은 양 = 정한 양, 남은 날 = 기간 × 7이라 같은 값이다.
 * - 단백질 = g/kg × 지금 몸무게. 근력 운동 안 함 0.91, 함 1.6, 함 + 감량 2.0 (Q-V3-30 A). 1 g 단위로 반올림.
 * - 경고(반올림 전 값으로 판단): 주에 1 kg 넘게 감량·증량, 하루 칼로리가 기초대사량보다 낮음. 같으면 경고가 없다.
 * - 저장 불가: 반올림한 추천 값(= 하루 기준에 저장될 값)이 설정 범위(L3) 칼로리 1,000~5,000·단백질 30~400 밖. 하나라도 밖이면 저장 불가.
 * - 나이(올해 − 태어난 해)가 19~78 밖이면 추천 대신 "나이 밖" (2.5 ⑤). 넣은 기초대사량이 있어도 같다.
 * - 넣은 기초대사량이 있고 지금 몸무게가 넣은 날 몸무게와 5 kg 넘게 다르면 다시 재기를 권한다 (2.5 ⑤).
 * - 목표 날짜가 오늘이거나 지났거나 지금 몸무게가 목표 몸무게에 닿았으면(감량이면 이하, 증량이면 이상) 유지로 계산하고 goalReached (327행).
 *
 * 경계(같으면 경고 없음 등)가 부동소수 오차로 흔들리지 않게 모든 계산을 정수로 한다:
 * 몸무게·키·목표 양은 0.1 단위 정수(×10), 기초대사량은 1/8 kcal 단위 정수(6.25 × 키가 0.1 cm마다 0.625 kcal라 ×8이면 정수),
 * 활동 계수·단백질 g/kg은 ×100 정수다. 반올림은 반 올림(0.5는 위로)이다.
 */

import type { BodyActivity, BodyGoalKind, BodySex } from "./body-profile.ts";
import { addDays, daysBetween } from "./date.ts";
import { SETTINGS_LIMITS } from "./settings-input.ts";

/** 활동 계수 × 100 (FAO/WHO/UNU 예시 평균, Q-V3-29 A). */
const ACTIVITY_FACTOR_100: Record<BodyActivity, number> = {
  sedentary: 153,
  active: 176,
  very_active: 225,
};

/** 단백질 g/kg × 100 (Q-V3-30 A): 근력 운동 안 함 0.91 · 함 1.6 · 함 + 감량 2.0. */
const PROTEIN_PER_KG_100 = { none: 91, strength: 160, strengthLosing: 200 };

/** 1 kg 바꾸는 데 드는 칼로리 (2.5 ③, Hall 2008이 지적한 한계는 v3-plan에 적음). */
const KCAL_PER_KG = 7700;

/** 공식 추천을 내는 나이 (Mifflin 식을 만든 사람들의 나이, 2.5 ⑤). */
export const RECOMMENDATION_AGE = { min: 19, max: 78 } as const;

/** 넣은 기초대사량의 다시 재기를 권하는 몸무게 차이 (kg, 이 값을 **넘을** 때, 2.5 ⑤). */
export const REMEASURE_BMR_WEIGHT_DIFF_KG = 5;

/** 경고를 내는 주당 변화 (kg, 이 값을 **넘을** 때, 2.5 ③). */
export const WEEKLY_CHANGE_WARNING_KG = 1;

/** 기초대사량을 어디서 얻나: 넣은 값(그 값을 넣은 날의 몸무게와 함께) 또는 식(성별·키). */
export type BmrInput =
  | { kind: "entered"; kcal: number; weightKg: number }
  | { kind: "formula"; sex: BodySex; heightCm: number };

/** 목표: 유지, 또는 정한 날 고정해 둔 목표 몸무게·목표 날짜 (Q-T3-6 A). */
export type DailyStandardGoal =
  | { kind: "maintain" }
  | {
      kind: Exclude<BodyGoalKind, "maintain">;
      targetWeightKg: number;
      targetDate: string;
    };

export type DailyStandardInput = {
  /** 오늘 (한국 날짜, YYYY-MM-DD). 나이와 남은 날의 기준. */
  today: string;
  birthYear: number;
  /** 지금 몸무게 (kg, 소수 첫째 자리까지). 처음 추천은 넣은 몸무게, 다시 계산은 가장 최근 몸무게 기록. */
  currentWeightKg: number;
  activity: BodyActivity;
  strengthTraining: boolean;
  goal: DailyStandardGoal;
  bmr: BmrInput;
};

export const DAILY_STANDARD_WARNINGS = [
  /** 주에 1 kg 넘게 빼는 목표 */
  "weekly_loss_over_1kg",
  /** 주에 1 kg 넘게 찌우는 목표 */
  "weekly_gain_over_1kg",
  /** 하루 칼로리가 기초대사량보다 낮음 */
  "below_bmr",
] as const;
export type DailyStandardWarning = (typeof DAILY_STANDARD_WARNINGS)[number];

export type DailyStandardRecommendation = {
  ok: true;
  /** 하루 칼로리 (10 kcal 단위). 저장 불가일 때는 1,000 밑이나 5,000 위일 수 있다(음수도). */
  kcal: number;
  /** 하루 단백질 (1 g 단위). */
  proteinG: number;
  /** 쓴 기초대사량. kcal은 반올림하지 않은 값(식이면 1,673.75처럼 소수일 수 있다). 화면이 보일 때 반올림한다. */
  bmr: { kcal: number; source: "entered" | "calculated" };
  /** 경고. 저장은 막지 않고 확인을 한 번 더 받는다 (2.5 ③). 순서는 DAILY_STANDARD_WARNINGS 순. */
  warnings: DailyStandardWarning[];
  /** false면 하루 기준에 저장하지 않는다 (공통 용어 "저장 불가"). */
  savable: boolean;
  /** 넣은 기초대사량이 있고 지금 몸무게가 넣은 날 몸무게와 5 kg 넘게 다름. */
  remeasureBmr: boolean;
  /** 목표 날짜가 오늘이거나 지났거나 목표 몸무게에 닿아 유지로 계산했다 → "목표 새로 정하기" (327행). */
  goalReached: boolean;
};

export type DailyStandardResult =
  | DailyStandardRecommendation
  | { ok: false; reason: "age_out_of_range"; age: number };

/** 0.1 단위 값을 정수(×10)로. 입력은 소수 첫째 자리까지라는 전제(B3-41 검사)지만 부동소수 표기 오차를 지운다. */
function tenths(value: number): number {
  return Math.round(value * 10);
}

/** 반 올림 정수 나눗셈 (0.5는 위로). divisor > 0. */
function roundDiv(numerator: number, divisor: number): number {
  return Math.floor((2 * numerator + divisor) / (2 * divisor));
}

/** 나이: 올해(한국 날짜) − 태어난 해 (공통 용어 "나이", 생일 전후 1살 차이는 받아들임). */
export function ageOf(birthYear: number, today: string): number {
  return Number(today.slice(0, 4)) - birthYear;
}

/**
 * 목표를 정한 날 목표 몸무게·목표 날짜로 바꾼다 (Q-T3-6 A, 327행). 감량이면 지금 몸무게 − 양, 증량이면 + 양, 날짜는 정한 날 + 기간 × 7일.
 * 예: 2026-12-07에 75.0 kg에서 5 kg / 13주 감량 → 70.0 kg, 2027-03-08.
 */
export function goalTargetOf(
  goal: {
    kind: Exclude<BodyGoalKind, "maintain">;
    amountKg: number;
    weeks: number;
  },
  currentWeightKg: number,
  setOn: string,
): { targetWeightKg: number; targetDate: string } {
  const sign = goal.kind === "lose" ? -1 : 1;
  return {
    targetWeightKg:
      (tenths(currentWeightKg) + sign * tenths(goal.amountKg)) / 10,
    targetDate: addDays(setOn, goal.weeks * 7),
  };
}

/** 기초대사량 × 8 (정수). */
function bmrEighthsOf(input: DailyStandardInput, age: number): number {
  const { bmr } = input;
  if (bmr.kind === "entered") return 8 * bmr.kcal;
  // 10w = w10, 6.25h = 0.625 × h10, 5a, +5 / −161 를 모두 ×8.
  return (
    8 * tenths(input.currentWeightKg) +
    5 * tenths(bmr.heightCm) -
    40 * age +
    (bmr.sex === "male" ? 40 : -1288)
  );
}

/** 남은 목표: 남은 양(×10)과 남은 날. 유지이거나 날짜가 오늘·지났거나 닿았으면 null (Q-T3-6 A). */
function remainingGoalOf(
  goal: DailyStandardGoal,
  currentWeightKg: number,
  today: string,
): { kind: "lose" | "gain"; amount10: number; days: number } | null {
  if (goal.kind === "maintain") return null;
  const days = daysBetween(today, goal.targetDate);
  const amount10 =
    goal.kind === "lose"
      ? tenths(currentWeightKg) - tenths(goal.targetWeightKg)
      : tenths(goal.targetWeightKg) - tenths(currentWeightKg);
  if (days <= 0 || amount10 <= 0) return null;
  return { kind: goal.kind, amount10, days };
}

/**
 * 감량·증량 목표가 끝났는가: 목표 날짜가 오늘이거나 지났거나, 지금 몸무게가 목표에 닿음(감량이면 이하, 증량이면 이상).
 * 유지는 false. 추천의 goalReached와 같은 판단이다 (몸 정보 저장이 목표를 새로 정할지 볼 때도 쓴다, B3-41).
 */
export function isGoalFinished(
  goal: DailyStandardGoal,
  currentWeightKg: number,
  today: string,
): boolean {
  return (
    goal.kind !== "maintain" &&
    remainingGoalOf(goal, currentWeightKg, today) === null
  );
}

/** 단백질 g/kg × 100. losing은 실제로 감량을 계산하는지(목표에 닿아 유지로 계산하면 false). */
function proteinPerKg100(strengthTraining: boolean, losing: boolean): number {
  if (!strengthTraining) return PROTEIN_PER_KG_100.none;
  return losing
    ? PROTEIN_PER_KG_100.strengthLosing
    : PROTEIN_PER_KG_100.strength;
}

/**
 * 하루 기준 공식 추천 (B3-42). 나이 밖이면 { ok: false, reason: "age_out_of_range" }.
 * 목표에 닿아 "유지로 계산"할 때는 단백질도 유지 기준이다(근력 운동이면 2.0이 아니라 1.6, Q-T3-6 A를 글자 그대로 읽음).
 */
export function recommendDailyStandard(
  input: DailyStandardInput,
): DailyStandardResult {
  const age = ageOf(input.birthYear, input.today);
  if (age < RECOMMENDATION_AGE.min || age > RECOMMENDATION_AGE.max) {
    return { ok: false, reason: "age_out_of_range", age };
  }

  const bmr8 = bmrEighthsOf(input, age);
  const remaining = remainingGoalOf(
    input.goal,
    input.currentWeightKg,
    input.today,
  );
  const days = remaining?.days ?? 1;

  // 하루 칼로리 × 800 × 남은 날 (정수). 하루 쓰는 칼로리 = bmr8 × 계수100 / 800.
  // 변화 칼로리 = amount10 / 10 × 7,700 ÷ days → ×800×days = amount10 × 616,000.
  const tdee800Days = bmr8 * ACTIVITY_FACTOR_100[input.activity] * days;
  const change800Days =
    remaining === null ? 0 : remaining.amount10 * KCAL_PER_KG * 80;
  const daily800Days =
    remaining?.kind === "lose"
      ? tdee800Days - change800Days
      : tdee800Days + change800Days;
  const kcal = 10 * roundDiv(daily800Days, 800 * days * 10);

  // 단백질 × 1000 = g/kg×100 × 몸무게×10.
  const proteinG = roundDiv(
    proteinPerKg100(input.strengthTraining, remaining?.kind === "lose") *
      tenths(input.currentWeightKg),
    1000,
  );

  const warnings: DailyStandardWarning[] = [];
  // 주당 변화 = amount10 / 10 × 7 / days > 1 ⇔ amount10 × 7 > days × 10.
  if (remaining !== null && remaining.amount10 * 7 > days * 10) {
    warnings.push(
      remaining.kind === "lose"
        ? "weekly_loss_over_1kg"
        : "weekly_gain_over_1kg",
    );
  }
  // 하루 칼로리 < 기초대사량 ⇔ daily800Days < bmr8 × 100 × days.
  if (daily800Days < bmr8 * 100 * days) warnings.push("below_bmr");

  const limits = SETTINGS_LIMITS;
  const savable =
    kcal >= limits.dailyKcal.min &&
    kcal <= limits.dailyKcal.max &&
    proteinG >= limits.dailyProteinG.min &&
    proteinG <= limits.dailyProteinG.max;

  const remeasureBmr =
    input.bmr.kind === "entered" &&
    Math.abs(tenths(input.currentWeightKg) - tenths(input.bmr.weightKg)) >
      REMEASURE_BMR_WEIGHT_DIFF_KG * 10;

  return {
    ok: true,
    kcal,
    proteinG,
    bmr: {
      kcal: bmr8 / 8,
      source: input.bmr.kind === "entered" ? "entered" : "calculated",
    },
    warnings,
    savable,
    remeasureBmr,
    goalReached: input.goal.kind !== "maintain" && remaining === null,
  };
}
