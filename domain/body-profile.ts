/**
 * 몸 정보와 몸무게 기록의 값 목록 (v3 묶음 나, docs/api-v3.md 8.1, v3-plan 2.5 ⑥). 순수 값만 둔다. 앱도 import한다.
 *
 * 표(body_profiles, weight_records)는 B3-40이 만들고(① 거둠 때 지우는 대상), 칸 검사·저장·읽기는 B3-41이,
 * 계산(활동량 계수 1.53·1.76·2.25 등)은 B3-42가 맡는다.
 */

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
