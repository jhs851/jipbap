/**
 * 공식 추천·다시 계산의 값과 결과 (v3 묶음 나 B3-43, docs/api-v3.md 8.5·8.6·8.13). 순수 값과 함수만 둔다. 앱도 import한다.
 *
 * - 추천과 다시 계산은 같은 계산이다: 저장된 몸 정보 + 지금 몸무게(가장 최근 몸무게 기록) + 오늘로 recommendDailyStandard(B3-42)를 부른다.
 *   목표는 정한 날 고정한 목표 몸무게·목표 날짜로 넘긴다(Q-T3-6 A). 처음 추천은 남은 양·남은 날이 정한 양·기간 × 7과 같다.
 * - 서버 흐름은 data/body-recommendation.ts, 주소는 app/api/body-profile/recommendation(/apply).
 */

import type { BodyProfileReadView, BodyProfileView } from "./body-profile.ts";
import type {
  DailyStandardInput,
  DailyStandardRecommendation,
} from "./daily-standard.ts";

/**
 * 의학 조언 문구 (공통 용어, v3-plan 2.3). 추천·다시 계산 결과에 늘 싣는다. 대화의 기준 줄(B3-44)도 이 값을 쓴다.
 * 뜻은 티켓이 정했고 글자는 designer(D3-17)가 정했다 (design-v3 48.5 확정, F3-28에서 바꿈) — 바꾸면 이 값 하나만 고친다.
 */
export const BODY_RECOMMENDATION_DISCLAIMER =
  "일반적인 계산식에 따른 참고 제안이며 의학적 진단·처방이 아닙니다. 질환이 있거나 임신·수유 중이면 먼저 의사와 상담해 주세요.";

/** 추천에 쓴 지금 몸무게 (`GET /api/body-profile`의 currentWeight와 같은 모양). */
export type RecommendationWeight = NonNullable<
  BodyProfileReadView["currentWeight"]
>;

/**
 * `GET /api/body-profile/recommendation`의 view. 계산 값(B3-42)에 이 계산이 쓴 지금 몸무게, 오래된 몸무게, 의학 조언 문구를 더했다.
 * - staleWeight: 지금 몸무게가 오래됨(오늘보다 14일 넘게 앞)이면 `{ since: 그 날짜 }`. 계산은 그대로 된다(B3-43 5번).
 * - goalReached: 목표 날짜가 오늘·지남이거나 목표에 닿아 유지로 계산했다 → "목표 새로 정하기" (B3-43 6번).
 */
export type BodyRecommendationView = Omit<DailyStandardRecommendation, "ok"> & {
  currentWeight: RecommendationWeight;
  staleWeight: { since: string } | null;
  disclaimer: string;
};

/**
 * 추천을 내지 못하는 사유 (200, api-v3 8.6). 확인 순서는 이 순서다.
 * - no_body_profile: 몸 정보가 없음 (① 없음·거둠이면 몸 정보가 지워졌거나 읽히지 않으므로 이것)
 * - no_current_weight: 몸무게 기록이 하나도 없음 → "몸무게를 넣어 주세요" (B3-41 5번)
 * - age_out_of_range: 나이(올해 − 태어난 해)가 19~78 밖 → "기준을 직접 넣어 주세요". age는 그 나이
 */
export type BodyRecommendationRejection =
  | { ok: false; reason: "no_body_profile" }
  | { ok: false; reason: "no_current_weight" }
  | { ok: false; reason: "age_out_of_range"; age: number };

export type BodyRecommendationResult =
  | { ok: true; view: BodyRecommendationView }
  | BodyRecommendationRejection;

/** `POST /api/body-profile/recommendation/apply` 본문: 화면에 보인 추천 값. */
export type BodyRecommendationApplyInput = { kcal: number; proteinG: number };

/**
 * 추천 저장의 결과 (200).
 * - recommendation_changed: 서버가 다시 계산한 값이 보낸 값과 다름(다른 기기에서 몸무게를 넣음, 날짜가 바뀜 등). 새 추천을 view로 준다. 저장하지 않음
 * - recommendation_out_of_range: 저장 불가(칼로리 1,000~5,000이나 단백질 30~400 밖). 저장하지 않음
 * - 추천을 내지 못하는 사유(위)도 그대로 온다. 저장하지 않음
 */
export type ApplyBodyRecommendationResult =
  | { ok: true }
  | BodyRecommendationRejection
  | {
      ok: false;
      reason: "recommendation_changed";
      view: BodyRecommendationView;
    }
  | { ok: false; reason: "recommendation_out_of_range" };

/**
 * 저장 본문 읽기. kcal·proteinG가 둘 다 JSON 정수가 아니면 null(주소가 400 invalid_input). 범위는 보지 않는다(서버 계산과 같은지만 본다).
 */
export function parseBodyRecommendationApplyInput(
  body: Record<string, unknown>,
): BodyRecommendationApplyInput | null {
  const { kcal, proteinG } = body;
  if (!Number.isInteger(kcal) || !Number.isInteger(proteinG)) return null;
  return { kcal: kcal as number, proteinG: proteinG as number };
}

/**
 * 저장된 몸 정보와 지금 몸무게 → 계산 함수 입력. 넣은 기초대사량이 있으면 그 값과 넣은 날 몸무게를, 없으면 성별·키로 식을 쓴다.
 * 목표는 정한 날 고정한 목표 몸무게·목표 날짜다(Q-T3-6 A). DB 검사(0041)가 막는 모양(식인데 성별·키 없음 등)이 오면 던진다.
 */
export function dailyStandardInputOf(
  profile: BodyProfileView,
  currentWeightKg: number,
  today: string,
): DailyStandardInput {
  return {
    today,
    birthYear: profile.birthYear,
    currentWeightKg,
    activity: profile.activity,
    strengthTraining: profile.strengthTraining,
    goal: goalOf(profile),
    bmr: bmrOf(profile),
  };
}

function goalOf(profile: BodyProfileView): DailyStandardInput["goal"] {
  if (profile.goalKind === "maintain") return { kind: "maintain" };
  if (profile.goalTargetWeightKg === null || profile.goalTargetDate === null) {
    throw new Error("감량·증량 목표에 목표 몸무게·목표 날짜가 없다");
  }
  return {
    kind: profile.goalKind,
    targetWeightKg: profile.goalTargetWeightKg,
    targetDate: profile.goalTargetDate,
  };
}

function bmrOf(profile: BodyProfileView): DailyStandardInput["bmr"] {
  if (profile.bmrKcal !== null) {
    if (profile.bmrWeightKg === null) {
      throw new Error("넣은 기초대사량에 그날 몸무게가 없다");
    }
    return {
      kind: "entered",
      kcal: profile.bmrKcal,
      weightKg: profile.bmrWeightKg,
    };
  }
  if (profile.sex === null || profile.heightCm === null) {
    throw new Error("넣은 기초대사량이 없는데 성별·키가 없다");
  }
  return { kind: "formula", sex: profile.sex, heightCm: profile.heightCm };
}
