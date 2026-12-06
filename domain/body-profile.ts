/**
 * 몸 정보와 몸무게 기록의 값 목록 (v3 묶음 나, docs/api-v3.md 8.1, v3-plan 2.5 ⑥). 순수 값만 둔다. 앱도 import한다.
 *
 * 표(body_profiles, weight_records)는 B3-40이 만들고(① 거둠 때 지우는 대상), 칸 검사·저장·읽기는 B3-41이,
 * 계산(활동량 계수 1.53·1.76·2.25 등)은 B3-42가 맡는다.
 */

import { daysBetween } from "./date.ts";

/** 계산용 성별 (Mifflin-St Jeor 식이 두 값만 있다). 넣은 기초대사량이 있으면 없어도 된다. */
export const BODY_SEXES = ["male", "female"] as const;
export type BodySex = (typeof BODY_SEXES)[number];

/** 활동량 3단계 (Q-V3-29 A, 324행): 앉아서 지냄 1.53 · 활동적 1.76 · 매우 활동적 2.25. */
export const BODY_ACTIVITIES = ["sedentary", "active", "very_active"] as const;
export type BodyActivity = (typeof BODY_ACTIVITIES)[number];

/** 목표: 유지·감량·증량. 유지면 양·기간·목표 몸무게·목표 날짜가 없다. */
export const BODY_GOAL_KINDS = ["maintain", "lose", "gain"] as const;
export type BodyGoalKind = (typeof BODY_GOAL_KINDS)[number];

/**
 * 값의 출처: 직접(화면·대화) 또는 건강 앱. 몸무게 기록의 출처와 몸 정보 키의 출처(331행)가 같은 값을 쓴다.
 * 건강 앱 출처 값과 그 값으로 계산한 숫자는 AI로 보내지 않는다 (공통 사실 4, api-v3 8.8).
 */
export const BODY_VALUE_SOURCES = ["manual", "health"] as const;
export type BodyValueSource = (typeof BODY_VALUE_SOURCES)[number];

/**
 * 오래된 몸무게의 날수 (B3-35 결정, api-v3 8.9). 지금 몸무게의 날짜가 오늘(한국 날짜)보다 이 날수를 **넘게** 앞이면 오래됨
 * (14일 전은 아니고 15일 전부터).
 */
export const STALE_WEIGHT_DAYS = 14;

/** 몸 정보 한 줄의 읽기 모양 (`GET /api/body-profile`의 profile, B3-41). 저장 본문(PUT)과 같은 칸 이름에 정한 날 고정 값을 더했다. */
export type BodyProfileView = {
  birthYear: number;
  sex: BodySex | null;
  heightCm: number | null;
  /** 키의 출처. 키가 없으면 null. "health"면 건강 앱에서 채운 키를 바꾸지 않고 저장한 것 (331행). */
  heightSource: BodyValueSource | null;
  activity: BodyActivity;
  strengthTraining: boolean;
  goalKind: BodyGoalKind;
  /** 목표를 정할 때 넣은 양·기간. 유지면 null. */
  goalAmountKg: number | null;
  goalWeeks: number | null;
  /** 목표를 정한 날과, 그날 고정한 목표 몸무게·목표 날짜 (Q-T3-6 A). 유지면 목표 몸무게·날짜가 null. */
  goalSetOn: string;
  goalTargetWeightKg: number | null;
  goalTargetDate: string | null;
  /** 넣은 기초대사량, 잰 날, 그 값을 넣거나 고친 날의 지금 몸무게. 넣지 않았으면 셋 다 null. */
  bmrKcal: number | null;
  bmrMeasuredOn: string | null;
  bmrWeightKg: number | null;
};

/** 몸무게 기록 한 줄 (`GET /api/weight-records`). 직접 줄은 체지방률이 없고, 건강 앱 줄은 골격근량이 없으며 몸무게가 없을 수도 있다. */
export type WeightRecordView = {
  date: string;
  weightKg: number | null;
  skeletalMuscleKg: number | null;
  bodyFatPct: number | null;
  source: BodyValueSource;
};

/** `GET /api/body-profile`의 view. ① 없음이면 profile·currentWeight가 null이다 (B3-40 1번). */
export type BodyProfileReadView = {
  profile: BodyProfileView | null;
  /** 지금 몸무게: 몸무게가 있는 가장 최근 기록. 없으면 null (B3-41 5번). */
  currentWeight: {
    date: string;
    weightKg: number;
    source: BodyValueSource;
  } | null;
  /** 지금 몸무게가 오래됨이면 그 날짜 (since = currentWeight.date). 아니면 null. */
  staleWeight: { since: string } | null;
};

/** 지금 몸무게 날짜가 오래됨인가: 오늘보다 STALE_WEIGHT_DAYS를 넘게 앞 (2026-12-21이면 12-07은 아님, 12-06은 오래됨). */
export function isStaleWeight(date: string, today: string): boolean {
  return daysBetween(date, today) > STALE_WEIGHT_DAYS;
}
