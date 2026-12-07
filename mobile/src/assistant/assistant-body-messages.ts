/** 대화의 몸 정보 줄·사유·② 흐름 문구 (docs/design-v3/20-talk-body.md 50장, 47.5) */

/** 50.1 줄 제목 */
export const SAVE_PROFILE_TITLE = "몸 정보 저장";
export const APPLY_STANDARD_TITLE = "하루 기준 바꾸기";

/** 50.1 ① 오늘 몸무게 줄이 건강 앱 줄이었을 때 */
export const TODAY_HEALTH_REPLACED =
  "오늘의 건강 앱 값과 체지방률은 지워지고 넣은 값이 직접 기록이 됩니다.";
export const NEW_RECORD = "새 기록";
export const GOAL_RESET = "목표 다시 정함";
export const GOAL_RESET_FROM_TODAY = "오늘부터 다시 정함";

/** 50.1 ③ */
export const GOAL_REACHED_LINE =
  "목표가 끝나 유지 기준으로 계산했습니다. 새 목표는 몸 정보에서 정해 주세요.";
export const REMEASURE_LINE =
  "기초대사량을 잰 뒤 몸무게가 5 kg 넘게 바뀌었습니다. 다시 재서 넣으면 더 맞습니다.";
export const BELOW_BMR_LINE = "하루 칼로리가 기초대사량보다 낮습니다.";
export const RISK_FOOTNOTE =
  "무리한 목표는 건강을 해칠 수 있습니다. 적용하기 전에 의사나 영양 전문가와 상담해 보세요.";
export const NUMBERS_SHOWN_TO_USER_ONLY =
  "건강 앱에서 가져온 값으로 계산해, 이 숫자는 AI에게 보내지 않고 여기에만 보입니다.";

/** 50.5 관찰 1: 무리한 목표의 몸 정보 저장 줄 */
export const OUT_OF_RANGE_GOAL_NOTICE =
  "이 목표로는 하루 기준을 낼 수 없습니다. 넣고 적용하면 몸 정보만 저장되고 하루 기준은 그대로입니다.";

/** 50.4 사유 앞자리 (actionType별) */
export const BODY_REASON_PREFIX = {
  update_body_profile: "몸 정보 저장",
  save_body_profile: "몸 정보 저장",
  record_weight: "몸무게 기록",
} as const;

export const NO_BODY_PROFILE =
  "몸 정보가 없어 하루 기준을 계산할 수 없습니다. 키·몸무게·나이·활동량·목표를 말해 주거나, 몸 정보 화면에서 넣어 주세요.";
export const NO_CURRENT_WEIGHT =
  "몸무게 기록이 없어 하루 기준을 계산할 수 없습니다. 지금 몸무게를 함께 말해 주세요. 예: 오늘 73킬로, 기준 다시 계산해 줘";
export const STALE_WEIGHT =
  "마지막 몸무게 기록이 2주 넘게 지났습니다. 지금 몸무게를 함께 말해 주세요. 예: 오늘 73킬로, 기준 다시 계산해 줘";
export const RECOMMENDATION_OUT_OF_RANGE =
  "계산한 기준이 저장할 수 있는 범위(하루 1,000~5,000 kcal, 단백질 30~400 g)를 벗어나 하루 기준은 바꾸지 않습니다. 목표의 양이나 기간을 늘려 다시 말해 주세요.";
export const RECOMMENDATION_CHANGED_LINE =
  "하루 기준: 목록을 만든 뒤 몸 정보나 몸무게가 달라져 계산이 바뀌었습니다. 다시 말해 주세요.";
export const RECOMMENDATION_CHANGED_GUIDE =
  "적용하지 않았습니다. 하루 기준 계산이 바뀌었습니다. 다시 보내 새 목록을 받아 주세요.";

export function ageOutOfRangeText(age: number | null): string {
  const who = age === null ? "이 나이에는" : `${age}세에는`;
  return `${who} 하루 기준을 추천하지 않습니다. 계산식이 19~78세 성인을 바탕으로 만든 것이라서입니다. 하루 기준은 설정에서 직접 넣어 주세요.`;
}

export function standardAlreadySetText(standard: string): string {
  return `하루 기준은 이미 ${standard}입니다. 지금 몸 정보로 다시 계산해도 같습니다.`;
}

/** 50.4 단추 */
export const OPEN_BODY_PROFILE = "몸 정보 화면 열기";
export const GO_TO_SETTINGS = "설정 화면으로 가기";

/** 50.3 경고가 있는 하루 기준 적용 경고창 */
export const WARNING_APPLY_TITLE = "경고가 있는 기준을 적용할까요?";
export const WARNING_APPLY_ADVICE =
  "이 기준으로 지내기 전에 의사나 영양 전문가와 상담해 보세요.";
export const WARNING_APPLY_CANCEL = "취소";
export const WARNING_APPLY_OK = "적용";

/** 47.5 ① 없음·다시 동의 전 사유 */
export const BODY_CONSENT_REQUIRED =
  "몸 정보 저장 동의가 없어 대화로는 몸 정보를 다룰 수 없습니다. 몸 정보 화면에서 먼저 동의하고 넣어 주세요.";
/** 47.5 ② 거절 안내 */
export const BODY_AI_DECLINED =
  "몸 정보를 AI로 보내지 않아 대화로는 할 수 없습니다. 몸 정보 화면에서는 직접 넣고 기준을 계산할 수 있습니다.";
