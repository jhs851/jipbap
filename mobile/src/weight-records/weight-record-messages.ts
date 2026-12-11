/**
 * 몸무게 기록과 다시 계산의 글자 (docs/design-v3/19-weight-records.md 49장).
 * 몸무게·골격근량 칸 라벨, 꼬리말, 버리기 경고창은 48.3과 같아 body-profile-messages.ts의 것을 쓴다.
 */

/** 49.1 몸 정보 화면 */
export const RECALC_STANDARD = "하루 기준 다시 계산";
export const ADD_TODAY_WEIGHT = "오늘 몸무게 넣기";
export const NO_WEIGHT_NOTE = "몸무게를 넣으면 하루 기준을 계산할 수 있습니다.";
export const RECORDS_HEADER = "몸무게 기록";
export const SAME_DAY_FOOTER =
  "같은 날 직접 넣은 값이 있으면 건강 앱 값 대신 직접 값을 씁니다.";

/** 49.1 3번 오래된 몸무게 설명 줄 (날짜는 `11.20(금)`) */
export function staleNoteText(date: string): string {
  return `${date} 뒤로 몸무게 기록이 없습니다. 하루 기준을 다시 계산하기 전에 지금 몸무게를 넣으면 더 맞는 기준이 나옵니다.`;
}

/** 49.1 5번 **모두 보기 ({n})** */
export function showAllText(count: number): string {
  return `모두 보기 (${count})`;
}

/** 49.2 몸무게 기록 화면 */
export const RECORDS_TITLE = "몸무게 기록";
export const ADD_WEIGHT_BUTTON = "몸무게 넣기";
export const SOURCE_LABEL = { manual: "직접", health: "건강 앱" } as const;
export const NO_WEIGHT_VALUE = "몸무게 없음";
export const BLANK_TITLE = "몸무게 기록이 없습니다";
export const BLANK_BODY =
  "몸무게를 넣으면 날짜마다 기록이 쌓이고, 하루 기준을 계산할 때 가장 최근 몸무게를 씁니다.";

/** 49.3 넣기·고치기 화면 */
export const ADD_TITLE = "몸무게 넣기";
export const EDIT_TITLE = "몸무게 고치기";
export const DATE_LABEL = "날짜";
export const WEIGHT_PLACEHOLDER = "예: 72.4";
export const SAVE = "저장";
export const DELETE_RECORD = "이 기록 지우기";
export const DELETING = "지우는 중…";
export const DELETE_FAILED = "지우지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
export const DELETED = "몸무게 기록을 지웠습니다.";
export const HEALTH_EDIT_NOTE =
  "건강 앱에서 가져온 값입니다. 저장하면 직접 기록으로 바뀌고, 그 뒤로는 건강 앱 값이 이 날을 바꾸지 않습니다.";
export const BODY_FAT_CLEARED = "이 날의 체지방률은 지워집니다.";

/** 49.3 고치기에서 건강 앱 줄의 체지방률 (`18.2`) */
export function bodyFatClearedText(percent: string): string {
  return `이 날의 체지방률 ${percent}%는 지워집니다.`;
}

/**
 * 49.3 넣기에서 고른 날에 이미 기록이 있을 때. 출처는 앞에 말로, 값은 괄호로 (49.12: `직접이`로 읽히던 문구를 고침).
 * value는 49.2 줄의 가운데 값 (`73.4 kg · 체지방률 18.2%`)
 */
export function existingDayText(
  source: "manual" | "health",
  value: string,
): string {
  const owner = source === "manual" ? "직접 넣은 기록" : "건강 앱 기록";
  return `이 날 ${owner}(${value})이 있습니다. 저장하면 넣은 값으로 바뀝니다.`;
}

/** 49.3 저장 성공 뒤 돌아간 화면의 완료 알림 줄 */
export function savedText(date: string, weightKg: string): string {
  return `${date} 몸무게 ${weightKg} kg을 기록했습니다.`;
}

/** 49.3 칸 아래 오류 문구 (48.3 표와 같은 문장, 이 화면의 칸만) */
export const FIELD_ERROR = {
  date: {
    invalid: "날짜를 다시 골라 주세요.",
    future_date: "오늘이나 그 전 날짜만 기록할 수 있습니다.",
  },
  weightKg: {
    required: "몸무게를 넣어 주세요.",
    invalid: "몸무게는 숫자로 넣어 주세요.",
    out_of_range: "몸무게는 30.0~300.0 kg 사이로 넣어 주세요.",
    too_precise: "몸무게는 소수 첫째 자리까지 넣어 주세요.",
  },
  skeletalMuscleKg: {
    invalid: "골격근량은 숫자로 넣어 주세요.",
    out_of_range: "골격근량은 5.0~100.0 kg 사이로 넣어 주세요.",
    too_precise: "골격근량은 소수 첫째 자리까지 넣어 주세요.",
  },
} as const;
export const FIELD_ERROR_OTHER = "이 항목을 확인해 주세요.";

/** 49.3 지우기 경고창 */
export const DELETE_TITLE = "이 몸무게 기록을 지울까요?";
export const DELETE_CANCEL = "취소";
export const DELETE_CONFIRM = "지우기";
/** 건강 앱 줄을 지울 때 (56.3: 지운 날의 건강 앱 값은 다시 가져오지 않는다, B3-65) */
export const DELETE_HEALTH_NOTE =
  "건강 앱의 기록은 그대로이지만, 이 날의 건강 앱 값은 다시 가져오지 않습니다. 이 날에 직접 넣으면 다시 기록됩니다.";
/** 직접 넣은 줄이고 이 기기가 건강 앱을 연결했을 때 (56.3) */
export const DELETE_LINKED_NOTE = "이 날의 건강 앱 값은 가져오지 않습니다.";
export const DELETE_LAST_NOTE =
  "남은 몸무게 기록이 없어 하루 기준을 다시 계산하려면 몸무게를 새로 넣어야 합니다.";

/** 49.3 지우기 경고창 본문 첫 문장 (`12.5(토)`, `73.4 kg`) */
export function deleteBodyText(date: string, value: string): string {
  return `${date} ${value} 기록이 지워지고 되돌릴 수 없습니다.`;
}

/** 49.3 지우는 줄이 지금 몸무게이고 다른 줄이 있을 때 */
export function nextCurrentText(date: string, value: string): string {
  return `지금 몸무게는 ${date} ${value}이 됩니다.`;
}

/** 49.4 오래된 몸무게 권함 경고창 */
export const STALE_ALERT_TITLE = "지금 몸무게를 먼저 넣을까요?";
export const STALE_ALERT_ADD = "몸무게 넣기";
export const STALE_ALERT_USE = "이 몸무게로 계산";
export const STALE_ALERT_CANCEL = "취소";

export function staleAlertBody(date: string, weight: string): string {
  return `마지막 몸무게는 ${date}의 ${weight}입니다. 2주 넘게 지난 몸무게로 계산하면 기준이 지금 몸과 맞지 않을 수 있습니다.`;
}
