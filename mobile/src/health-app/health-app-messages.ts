/** 건강 앱 묶음의 문구 (design-v3 51.3·51.4·51.6). 말투는 합니다체 (31.1) */

export const HEALTH_HEADER = "건강 앱";

/** 모든 상태의 꼬리말 끝 (51.3 AI 안내 문장, D3-20 3번) */
const AI_SENTENCE =
  "건강 앱에는 아무것도 쓰지 않고, 가져온 값은 AI로 보내지 않습니다.";

export const HEALTH_FOOTER = {
  notLinked: `건강 앱의 몸무게·체지방률·키를 읽어 옵니다. ${AI_SENTENCE}`,
  imported: `앱을 열 때마다 건강 앱의 새 몸무게·체지방률을 가져옵니다. 가져오기를 멈추려면 아이폰 설정 > 건강 > 데이터 접근 및 기기 > 집밥에서 읽기 허용을 끕니다. ${AI_SENTENCE}`,
  empty: AI_SENTENCE,
} as const;

export const IMPORT_FROM_HEALTH = "건강 앱에서 가져오기";
export const IMPORT_FROM_HEALTH_HINT =
  "건강 앱의 몸무게, 체지방률, 키를 읽어 옵니다";
export const IMPORTING = "건강 앱에서 가져오는 중…";
export const IMPORTING_READER = "건강 앱에서 가져오는 중";
export const IMPORT_NOW = "지금 가져오기";

export const HEALTH_ROW_LABEL = "건강 앱";
export function importedAt(moment: string): string {
  return `${moment} 가져옴`;
}
export const NO_IMPORTED_RECORD = "가져온 기록 없음";
export const EMPTY_NOTE =
  "건강 앱에서 가져온 몸무게가 없습니다. 건강 앱에 기록이 없거나, 읽기 허용이 꺼져 있거나, 허용한 기간에 기록이 없을 수 있습니다. 허용과 기간은 아이폰 설정 > 건강 > 데이터 접근 및 기기 > 집밥에서 바꿉니다.";
export const OPEN_PHONE_SETTINGS = "아이폰 설정 열기";
/** 이 단추가 여는 집밥 설정 화면에는 건강 항목이 없다 (51.16) */
export const OPEN_PHONE_SETTINGS_HINT =
  "아이폰 설정을 엽니다. 읽기 허용은 그 안의 건강 항목에서 바꿉니다";
export const ADD_WEIGHT_MYSELF = "몸무게 직접 기록하기";

/** 결과 알림 줄 (51.4 표) */
function withSkipped(first: string, skipped: number): string {
  return skipped > 0
    ? `${first} 범위를 벗어난 ${skipped}일치는 건너뛰었습니다.`
    : first;
}
export function importedNotice(saved: number, skipped: number): string {
  return withSkipped(`건강 앱에서 ${saved}일치 기록을 가져왔습니다.`, skipped);
}
export const NO_NEW_RECORD = "새 기록이 없습니다.";
/** 새 줄 0: 모두 범위 밖이었으면 건너뜀 문장을 붙인다 (51.13 fe 2) */
export function noNewRecordNotice(skipped: number): string {
  return withSkipped(NO_NEW_RECORD, skipped);
}
export const READ_FAILED =
  "건강 앱을 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
export const SEND_FAILED =
  "건강 앱 기록을 보내지 못했습니다. 다음에 앱을 열 때 다시 보냅니다.";
/** 일부 기간 줄 (51.4, 51.17 5번): 넓히면 앱이 알아차려 365일을 다시 읽으므로 넓히는 경로를 알린다 */
export function limitedNotice(fromDay: string): string {
  return `건강 앱이 허용한 최근 기간(${fromDay} 이후)의 기록만 가져왔습니다. 아이폰 설정 > 건강 > 데이터 접근 및 기기 > 집밥에서 기간을 넓히면 최근 1년의 기록을 가져옵니다.`;
}

/** 키 칸 설명 줄 (51.6, 48.3 "건강 앱 키") */
export function heightFilledNote(day: string): string {
  return `건강 앱의 키입니다 (${day} 기록). 고치지 않고 저장하면 건강 앱 값으로 남아 AI로 보내지 않습니다.`;
}
export const HEIGHT_FILLED_READER = "건강 앱에서 채움";
