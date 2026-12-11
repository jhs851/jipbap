/**
 * 대화의 몸 정보 일 (v3 묶음 나 B3-44, docs/api-v3.md 8.5·8.6·8.8·8.14). 값·타입과 순수 함수만 둔다. 앱도 import한다.
 *
 * 줄 하나 = 기존 쓰기 함수 하나 (B2-18과 같은 원칙, 저장은 적용에서만):
 * - save_body_profile → saveBodyProfile (B3-41, `PUT /api/body-profile`과 같은 본문). 그날 몸무게 기록(직접)도 쓴다.
 * - record_weight → saveWeightRecord (B3-41, `PUT /api/weight-records/{date}`와 같은 검사). 같은 날 건강 앱 줄이 있어도 직접이 이긴다.
 * - apply_daily_standard → applyBodyRecommendation (B3-43). 서버가 다시 계산해 같을 때만 하루 기준에 저장한다.
 *
 * AI는 사용자가 말한 값만 넘긴다(BodyActionRequest). 숫자(하루 기준)는 서버 계산 함수(B3-42)만 낸다 (공통 사실 3).
 * 미리 보기 때 서버가 저장된 몸 정보와 합치고(update_body_profile), 기간을 주로 바꾸고(goalWeeksOf), 하루 기준을 계산한다.
 * 기능을 알린 요청(features에 BODY_INFO_FEATURE)에만 이 도구를 준다 (api-v3 8.7).
 */
import type { CurrentValue } from "./assistant-settings-action.ts";
import type {
  BodyActivity,
  BodyGoalKind,
  BodySex,
  BodyValueSource,
} from "./body-profile.ts";
import type {
  SaveBodyProfileResult,
  SaveWeightRecordResult,
} from "./body-profile-input.ts";
import type { DailyStandardWarning } from "./daily-standard.ts";
import { daysBetween, isDateString } from "./date.ts";

/**
 * 앱이 대화의 몸 정보 줄(몸 정보 저장, 몸무게 기록, 하루 기준 바꾸기)과 ② 필요 응답을 그릴 줄 안다는 표시 (요청 본문 features).
 * 이것을 실은 요청에만 몸 정보 도구를 AI에게 준다. 싣지 않은 요청(옛 TestFlight 빌드와 지금 앱)은 지금과 글자 하나 다르지 않다.
 */
export const BODY_INFO_FEATURE = "body_info";

/** 몸 정보 저장 줄이 싣는 본문: `PUT /api/body-profile` 본문과 같은 칸 (없는 칸은 null). 저장된 몸 정보와 합친 전체다. */
export type BodyProfileSaveBody = {
  birthYear: number | null;
  sex: BodySex | null;
  heightCm: number | null;
  heightSource: BodyValueSource | null;
  weightKg: number | null;
  skeletalMuscleKg: number | null;
  bmrKcal: number | null;
  bmrMeasuredOn: string | null;
  activity: BodyActivity | null;
  strengthTraining: boolean | null;
  goalKind: BodyGoalKind | null;
  goalAmountKg: number | null;
  goalWeeks: number | null;
};

/** 정해진 몸 정보 할 일 (적용이 받는다). */
export type BodyAction =
  | { type: "save_body_profile"; input: BodyProfileSaveBody }
  | {
      type: "record_weight";
      date: string;
      weightKg: number;
      /** 그날 직접 줄에 있던 골격근량을 그대로 두려면 그 값(말하지 않았을 때 서버가 채운다). 없으면 null. */
      skeletalMuscleKg: number | null;
    }
  | {
      /** 하루 기준 바꾸기: 서버가 계산한 값. 적용 때 다시 계산해 다르면 recommendation_changed로 거절한다. */
      type: "apply_daily_standard";
      kcal: number;
      proteinG: number;
    };

export type BodyActionType = BodyAction["type"];

export const BODY_ACTION_TYPES = [
  "save_body_profile",
  "record_weight",
  "apply_daily_standard",
] as const satisfies readonly BodyActionType[];

/**
 * 목표 기간을 사용자가 말한 단위 그대로. 셋 중 앞의 것 하나만 쓴다(주 → 개월 → 날짜). 모두 null이면 기간을 말하지 않았다.
 * - weeks: "12주"
 * - months: "3개월" (서버가 주로 바꾼다, goalWeeksOf)
 * - until: "내년 3월까지"의 날짜 (YYYY-MM-DD, 그 달까지면 그 달의 마지막 날)
 */
export type BodyGoalPeriod = {
  weeks: number | null;
  months: number | null;
  until: string | null;
};

/** 대화에서 사용자가 말한 몸 정보 (AI가 넘긴 값). null은 말하지 않음 — 서버가 저장된 몸 정보로 채운다(지금 몸무게는 빼고). */
export type BodyProfileChanges = {
  birthYear: number | null;
  sex: BodySex | null;
  heightCm: number | null;
  weightKg: number | null;
  skeletalMuscleKg: number | null;
  bmrKcal: number | null;
  bmrMeasuredOn: string | null;
  activity: BodyActivity | null;
  strengthTraining: boolean | null;
  goalKind: BodyGoalKind | null;
  goalAmountKg: number | null;
  goalPeriod: BodyGoalPeriod;
};

/**
 * 도구가 만든 "하려는 일". 미리 보기 때 지금 상태로 BodyAction이 된다.
 * - update_body_profile: 저장된 몸 정보와 합치고 기간을 주로 바꿔 save_body_profile. 모자란 칸·범위 밖은 invalid_input + errors.
 * - record_weight: 그대로 (골격근량을 말하지 않았으면 그날 직접 줄의 골격근량을 채운다).
 * - recalculate_daily_standard: 저장된 몸 정보·지금 몸무게(앞 줄을 적용한 상태)로 계산해 apply_daily_standard.
 */
export type BodyActionRequest =
  | { type: "update_body_profile"; changes: BodyProfileChanges }
  | Extract<BodyAction, { type: "record_weight" }>
  | { type: "recalculate_daily_standard" };

/**
 * 하루 기준 바꾸기 줄의 계산 정보 (미리 보기의 outcome, 앱의 줄이 그린다. AI에게는 가지 않는다).
 * - bmrSource: 쓴 기초대사량의 출처 (entered 넣은 값 · calculated 식, D3-19 1번)
 * - bmrKcal: 계산에 쓴 기초대사량(kcal, 반올림하지 않은 값 — 식이면 소수가 나올 수 있다(예: 1,659.75), 앱이 반올림). 몸 정보 화면
 *   추천(`GET /api/body-profile/recommendation`의 `bmr.kcal`, design-v3 48.4)과 같은 계산이다 (B3-66, api-v3 14.1).
 *   AI에게는 가지 않는다(aiViewOfBodyLine이 싣지 않는다). 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다
 *   (없으면 앱은 숫자 없는 지금 문장, design-v3 56.1).
 * - warnings·goalReached·remeasureBmr: 공식 추천(B3-43)과 같은 뜻
 * - disclaimer: 의학 조언 문구 (늘)
 * - numbersShownToUserOnly: 건강 앱 출처 값(지금 몸무게, 식에 쓴 키)으로 계산했다 → 숫자는 할 일 목록에만 있고 AI에게 보내지 않았다
 *   (팀 기본값 9). 앱은 AI 답에 숫자가 없을 수 있음을 안다(D3-19 4번).
 */
export type BodyStandardPreview = {
  bmrSource: "entered" | "calculated";
  bmrKcal?: number;
  warnings: DailyStandardWarning[];
  goalReached: boolean;
  remeasureBmr: boolean;
  disclaimer: string;
  numbersShownToUserOnly: boolean;
};

/**
 * 몸 정보 줄의 결과. 저장 함수의 결과 그대로에 아래가 더해졌다.
 * - body_consent_required: ① 없음·거둠·다시 동의 전 (몸 정보 화면으로 안내, screen settings)
 * - no_body_profile · no_current_weight · age_out_of_range(currentValues에 age) · recommendation_out_of_range: 공식 추천(B3-43)과 같은 뜻
 * - stale_weight: 지금 몸무게가 오래됨(14일 넘게 앞) — 대화는 먼저 지금 몸무게를 되묻는다 (B3-44 3번)
 * - already_set: 계산한 하루 기준이 지금 기준과 같다
 * - recommendation_changed: 적용 때 다시 계산한 값이 미리 본 값과 다름 (적용에서만)
 */
export type BodyActionOutcome =
  | SaveBodyProfileResult
  | SaveWeightRecordResult
  | { ok: true; standard: BodyStandardPreview }
  | {
      ok: false;
      reason:
        | "no_body_profile"
        | "no_current_weight"
        | "recommendation_out_of_range"
        | "recommendation_changed"
        | "stale_weight";
    }
  | { ok: false; reason: "age_out_of_range"; currentValues: CurrentValue[] }
  | { ok: false; reason: "already_set"; currentValues: CurrentValue[] };

/** 한 달의 평균 일수 (365.25 ÷ 12). "3개월"을 주로 바꿀 때 쓴다. */
const DAYS_PER_MONTH = 365.25 / 12;

/**
 * 목표 기간을 주로 (be 판단, api-v3 8.14). 사용자가 말한 그대로 받아 서버가 바꾼다(AI가 셈하지 않게).
 * - 주: 그대로 (범위·정수 검사는 몸 정보 검사가 한다)
 * - 개월: 개월 × 30.4375일 ÷ 7을 반올림 (3개월 13주, 6개월 26주, 1개월 4주, 12개월 52주)
 * - 날짜: 오늘부터 그날까지의 날수 ÷ 7을 반올림 (2026-12-07 → 2027-03-31은 114일, 16주). 오늘이거나 지났으면 0(범위 밖)
 * 기간을 말하지 않았거나 날짜 모양이 틀리면 null(저장된 기간을 쓰거나 required). 개월이 0 이하면 0.
 */
export function goalWeeksOf(
  period: BodyGoalPeriod,
  today: string,
): number | null {
  if (period.weeks !== null) return period.weeks;
  if (period.months !== null) {
    if (period.months <= 0) return 0;
    return Math.round((period.months * DAYS_PER_MONTH) / 7);
  }
  if (period.until !== null) {
    if (!isDateString(period.until)) return null;
    const days = daysBetween(today, period.until);
    if (days <= 0) return 0;
    return Math.round(days / 7);
  }
  return null;
}

/** 그 줄이 몸 정보 할 일인가. */
export function isBodyAction(action: { type: string }): action is BodyAction {
  return (BODY_ACTION_TYPES as readonly string[]).includes(action.type);
}
