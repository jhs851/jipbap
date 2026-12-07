/**
 * 몸 정보 화면·입력 화면·추천 기준 화면의 글자 (docs/design-v3/18-body-profile.md 48.2~48.4). 동의 문구는 body-consent-messages.ts.
 * 칸 오류 문구는 body-profile-format.ts의 fieldErrorText가 칸·코드로 고른다 (48.3 표).
 */

/** 48.1 설정 칸: 몸 정보가 있으면 */
export const ENTRANCE_PROFILE = "몸 정보";

/** 48.2 몸 정보 화면 */
export const STANDARD_HEADER = "하루 기준";
export const CURRENT_STANDARD = "지금 기준";
export const STANDARD_FOOTER =
  "지금 몸무게와 목표로 새 기준을 계산합니다. 저장하기 전에 결과를 보여 줍니다. 집밥이 먼저 다시 계산하자고 알리지 않습니다.";
export const PROFILE_HEADER = "몸 정보";
export const PROFILE_EMPTY_FOOTER =
  "키·몸무게·목표를 넣으면 하루 기준을 계산해 추천합니다.";
export const ADD_PROFILE = "몸 정보 넣기";
export const EDIT_PROFILE = "몸 정보 고치기";
export const GOAL_FINISHED_NOTE =
  "목표가 끝났습니다. 새 목표를 정하려면 몸 정보를 고쳐 주세요.";
export const CURRENT_WEIGHT_HEADER = "지금 몸무게";
export const NO_WEIGHT_RECORD = "기록 없음";
export const BMR_NOT_ENTERED = "넣지 않음";

/** 48.2 몸 정보 칸 라벨 */
export const LABEL = {
  birthYear: "태어난 해",
  bmr: "기초대사량",
  sex: "계산에 쓰는 성별",
  height: "키",
  activity: "활동량",
  strength: "근력 운동",
  goal: "목표",
} as const;

export const SEX_LABELS = { male: "남", female: "여" } as const;
export const STRENGTH_LABELS = { yes: "함", no: "안 함" } as const;
export const GOAL_LABELS = {
  maintain: "유지",
  lose: "감량",
  gain: "증량",
} as const;

/** 48.3 활동량 칸 셋 (값은 api `activity`) */
export const ACTIVITY_OPTIONS = [
  {
    value: "sedentary",
    title: "앉아서 지냄",
    description:
      "앉아서 일하고 운동은 거의 하지 않음. 예: 사무직, 집에서 주로 지냄",
  },
  {
    value: "active",
    title: "보통으로 움직임",
    description:
      "서서 일하거나 많이 걷는 일, 또는 앉아서 일하고 운동을 꾸준히 함",
  },
  {
    value: "very_active",
    title: "매우 활동적",
    description:
      "몸을 많이 쓰는 일을 하루 몇 시간씩 하거나, 힘든 운동을 매일 함",
  },
] as const;

/** 48.3 입력 화면 */
export const INPUT_GUIDE =
  "넣은 값으로 하루 칼로리·단백질을 계산해 추천합니다. 추천을 보고 확인해야 하루 기준이 바뀝니다.";
export const BASIC_HEADER = "기본";
export const WEIGHT_LABEL = "몸무게";
export const SKELETAL_LABEL = "골격근량";
export const BASIC_FOOTER = "골격근량은 기록만 하고 계산에는 쓰지 않습니다.";
export const WEIGHT_NOTE =
  "오늘 몸무게입니다. 저장하면 오늘 몸무게 기록이 됩니다.";
export const BMR_DATE_LABEL = "잰 날";
export const BMR_FOOTER =
  "인바디 같은 체성분 검사로 잰 값이 있으면 넣어 주세요. 넣으면 이 값으로 계산하고, 성별과 키는 묻지 않습니다. 없으면 성별·키·나이·몸무게로 어림합니다.";
export const SEX_HEIGHT_HEADER = "계산에 쓰는 성별과 키";
export const SEX_LABEL = "성별";
export const SEX_HEIGHT_FOOTER =
  "기초대사량을 어림하는 계산식이 남·여 두 값만 쓰기 때문에 두 가지로만 묻습니다. 계산에만 쓰고 다른 곳에 보이지 않습니다. 기초대사량을 넣으면 묻지 않습니다.";
export const HEIGHT_HEALTH_SAVED_NOTE =
  "건강 앱에서 가져온 키입니다. 고치지 않고 저장하면 건강 앱 값으로 남아 AI로 보내지 않습니다.";
export const STRENGTH_FOOTER =
  '헬스·맨몸 운동처럼 근육에 힘을 주는 운동을 꾸준히 하고 있으면 "함"입니다. 단백질 기준이 달라집니다.';
export const GOAL_AMOUNT_LABEL = {
  lose: "빼고 싶은 양",
  gain: "늘리고 싶은 양",
} as const;
export const GOAL_WEEKS_LABEL = "기간";
export const GOAL_FOOTER_MAINTAIN = "지금 몸무게를 지키는 기준으로 계산합니다.";
export const GOAL_FOOTER_MISSING =
  "몸무게·양·기간을 넣으면 목표 날짜와 몸무게가 보입니다.";
export const SAVE_AND_RECOMMEND = "저장하고 추천 보기";
export const SAVING = "저장 중…";
export const CHECK_INPUT = "입력을 확인해 주세요.";
export const DISCARD_TITLE = "입력한 내용을 버릴까요?";
export const DISCARD_BODY = "저장하지 않은 내용이 사라집니다.";
export const DISCARD_KEEP = "계속 입력";
export const DISCARD = "버리기";
export const PLACEHOLDER = {
  birthYear: "예: 1991",
  weight: "예: 75.0",
  height: "예: 170.0",
  optional: "선택",
  bmr: "모르면 비워 두기",
} as const;

/** 48.4 추천 기준 화면 */
export const RECOMMENDATION_TITLE = "추천 기준";
export const ROW = {
  kcal: "칼로리",
  protein: "단백질",
  bmr: "계산에 쓴 기초대사량",
  weight: "계산에 쓴 몸무게",
  goal: "목표",
} as const;
export const SAME_AS_NOW = "지금과 같음";
export const UNSAVABLE_VALUE = "저장할 수 없는 값";
export const ENTERED_VALUE = "넣은 값";
export const CALCULATED_VALUE = "계산값(어림)";
export const GOAL_REACHED_VALUE = "유지로 계산함 (목표가 끝남)";
export const GOAL_REACHED_NOTICE =
  "목표 날짜가 지났거나 목표 몸무게에 닿아, 지금 몸무게를 지키는 유지 기준으로 계산했습니다. 단백질도 유지 기준입니다. 새 목표가 있으면 몸 정보에서 정해 주세요.";
export const SET_NEW_GOAL = "목표 새로 정하기";
export const EDIT_BMR = "기초대사량 고치기";
export const CHECK_HEADER = "확인해 주세요";
export const WARNING_TEXT = {
  weekly_loss_over_1kg: "한 주에 1 kg 넘게 빼는 목표입니다.",
  weekly_gain_over_1kg: "한 주에 1 kg 넘게 늘리는 목표입니다.",
} as const;
export const WARNING_FOOTER =
  "무리한 목표는 건강을 해칠 수 있습니다. 저장할 수는 있지만, 이 기준으로 지내기 전에 의사나 영양 전문가와 상담해 보세요.";
export const UNSAVABLE_NOTICE =
  "이 추천은 저장할 수 없습니다. 하루 칼로리는 1,000~5,000 kcal, 단백질은 30~400 g 안이어야 합니다. 목표의 양이나 기간을 바꾸거나, 하루 기준을 직접 넣어 주세요.";
export const SAVE_NOTE_CHANGED =
  "저장하면 다음에 식단을 새로 짤 때부터 이 기준을 씁니다. 이미 짠 식단의 메뉴는 그대로이고, 하루 합계의 기준 표시는 새 기준으로 바로 다시 판정됩니다.";
export const SAVE_NOTE_SAME = "지금 하루 기준과 같습니다.";
export const SAVE_RECOMMENDATION = "이 기준으로 저장";
export const DONT_SAVE = "저장하지 않음";
export const CLOSE = "닫기";
export const ENTER_DIRECTLY = "기준 직접 넣기";
export const WARNING_ALERT_TITLE = "경고가 있는 기준을 저장할까요?";
export const WARNING_ALERT_ADVICE =
  "이 기준으로 지내기 전에 의사나 영양 전문가와 상담해 보세요.";
export const WARNING_ALERT_CANCEL = "취소";
export const WARNING_ALERT_SAVE = "저장";
export const RECOMMENDATION_CHANGED =
  "그사이 몸무게나 몸 정보가 바뀌어 추천이 달라졌습니다. 새 값을 확인하고 다시 저장해 주세요.";
export const PROFILE_SAVED_STANDARD_KEPT =
  "몸 정보를 저장했습니다. 하루 기준은 바꾸지 않았습니다.";

/** 48.4 B 추천을 낼 수 없을 때 */
export const BLANK_AGE_TITLE = "나이 때문에 추천하지 않습니다";
export const BLANK_WEIGHT_TITLE = "몸무게를 넣어 주세요";
export const BLANK_WEIGHT_BODY =
  "계산에 쓸 몸무게 기록이 없습니다. 오늘 몸무게를 넣으면 계산할 수 있습니다.";
export const ADD_WEIGHT = "몸무게 넣기";
export const BLANK_PROFILE_TITLE = "몸 정보가 없습니다";

/** 48.3 저장 주소가 403일 때 ① 시트에서 동의하지 않고 돌아옴 (47.2 넷째 줄) */
export const STORAGE_CONSENT_NEEDED =
  "몸 정보 저장에 동의해야 저장할 수 있습니다.";

/** 48.4 3번 `below_bmr` (기초대사량은 정수로 반올림해 쉼표를 붙인 값) */
export function belowBmrText(bmrKcal: string): string {
  return `하루 칼로리가 기초대사량(${bmrKcal} kcal)보다 낮습니다.`;
}

/** 48.4 2번 `remeasureBmr` (잰 때 몸무게 → 지금 몸무게, 소수 첫째 자리) */
export function remeasureText(fromKg: string, toKg: string): string {
  return `기초대사량을 잰 뒤 몸무게가 5 kg 넘게 바뀌었습니다 (${fromKg} → ${toKg} kg). 다시 재서 넣으면 더 맞는 기준이 나옵니다.`;
}

/** 48.4 2번 `staleWeight` */
export function staleWeightText(date: string): string {
  return `${date}에 잰 몸무게로 계산했습니다. 지금 몸무게를 넣으면 더 맞습니다.`;
}

/** 48.4 B `age_out_of_range` 본문 */
export function blankAgeBody(age: number): string {
  return `이 계산식은 19~78세 성인을 바탕으로 만든 것이라 ${age}세에는 추천을 내지 않습니다. 하루 기준을 직접 넣어 주세요.`;
}

/** 48.4 저장 성공 뒤 돌아간 곳의 완료 알림 줄 (조사가 숫자 단위에 붙지 않게 쌍점) */
export function standardAppliedText(kcal: string, proteinG: string): string {
  return `하루 기준을 바꿨습니다: ${kcal} kcal · 단백질 ${proteinG} g`;
}
