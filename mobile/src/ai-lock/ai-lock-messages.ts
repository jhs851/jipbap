/**
 * AI 잠금의 문구 (docs/design-v2.md 14.2~14.4). 명세의 굵은 글자 그대로다.
 */

/** 설정의 묶음 (14.3) */
export const AI_LOCK_HEADER = "AI 잠금";
export const LOCKED_FOOTER =
  "말로 시키기는 잠금 코드를 넣은 아이폰에서만 쓸 수 있습니다. 한 번 풀면 코드가 바뀌기 전까지 이 아이폰에서 풀린 채입니다.";
export const UNLOCKED_FOOTER =
  "이 아이폰에서 말로 시키기를 쓸 수 있습니다. 잠금 코드가 바뀌면 다시 잠깁니다.";
export const CODE_PLACEHOLDER = "잠금 코드";
export const UNLOCK = "풀기";
export const UNLOCKING = "푸는 중…";
export const UNLOCKED_DONE = "잠금을 풀었습니다. 말로 시키기를 쓸 수 있습니다.";
export const WRONG_CODE = "코드가 맞지 않습니다. 다시 확인해 주세요.";
export const TOO_MANY_ATTEMPTS =
  "틀린 시도가 많아 잠시 막혔습니다. 10분 뒤 다시 시도해 주세요.";
export const NOT_CONFIGURED =
  "서버에 잠금 코드가 설정되어 있지 않아 풀 수 없습니다. Vercel 환경 변수 AI_LOCK_CODE를 넣고 다시 배포한 뒤 시도해 주세요.";

/** 다시 잠김 (14.4) */
export const RELOCKED_SETTINGS_NOTICE =
  "잠금 코드가 바뀌어 다시 잠겼습니다. 새 코드를 넣어 주세요.";
export const RELOCKED_SHEET_NOTICE =
  "잠금 코드가 바뀌어 다시 잠겼습니다. 설정의 AI 잠금에 새 코드를 넣어 주세요.";

/** 잠긴 대화 막대를 누르면 (14.2) */
export const LOCKED_ALERT = {
  title: "말로 시키기가 잠겨 있습니다",
  body: "잠금 코드를 넣은 아이폰에서만 쓸 수 있습니다. 설정의 AI 잠금에 코드를 넣어 주세요. 식단·장보기·레시피는 지금처럼 화면에서 할 수 있습니다.",
  relockedBody:
    "잠금 코드가 바뀌어 다시 잠겼습니다. 설정의 AI 잠금에 코드를 넣어 주세요. 식단·장보기·레시피는 지금처럼 화면에서 할 수 있습니다.",
  close: "닫기",
  toSettings: "설정으로 가기",
} as const;
