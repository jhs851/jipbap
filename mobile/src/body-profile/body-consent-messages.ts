/**
 * 몸 정보 동의 둘의 문구 (docs/design-v3/17-body-consent.md 47장, 몸 정보 화면 48.1·48.2). 명세의 굵은 글자 그대로다.
 * 문구 날짜는 2026-12-07 (47.0). 이 문구를 고치면 B3-47이 정하는 문구 버전도 함께 바꾼다 (api-v3 8.2).
 */

/** 다시 동의 전(outdated)의 시트 제목 (47.1) */
const OUTDATED_TITLE = "바뀐 내용에 다시 동의해 주세요";

/** ① 몸 정보 저장 동의 시트 (47.2) */
export const STORAGE_SHEET = {
  sheetTitle: "몸 정보 저장 동의",
  title: "몸 정보를 넣기 전에",
  outdatedTitle: OUTDATED_TITLE,
  body: "키·몸무게 같은 몸 정보는 건강에 관한 정보라 법에서 민감정보로 다룹니다. 집밥 서버(대한민국 서울)에 저장하려면 가입 때의 동의와 따로, 아래 내용에 동의해 주세요.",
  rows: [
    {
      label: "저장하는 것",
      value:
        "태어난 해, 계산에 쓰는 성별, 키, 몸무게와 날짜별 몸무게 기록, 골격근량, 직접 넣은 기초대사량과 잰 날, 활동량, 근력 운동 여부, 목표. 건강 앱에서 가져온 몸무게·체지방률 기록과 키도 여기에 저장됩니다.",
    },
    {
      label: "쓰는 곳",
      value:
        "하루 칼로리·단백질 기준 추천과 다시 계산, 몸무게 기록. 다른 사람에게 보이지 않고 광고에 쓰지 않습니다.",
    },
    {
      label: "두는 기간",
      value:
        "동의를 거두거나 계정을 지울 때까지. 거두면 바로 지웁니다. 지우기 전에 만든 암호화 백업에는 최대 90일 남을 수 있습니다.",
    },
  ],
  note: "동의하지 않아도 하루 기준은 직접 넣을 수 있고, 식단·장보기·레시피도 그대로 쓸 수 있습니다. 이 동의만으로는 몸 정보가 AI로 가지 않습니다. 동의는 설정 > 몸 정보에서 언제든 거둘 수 있습니다.",
  agree: "동의하고 계속",
} as const;

/** ② 몸 정보 AI 전송 동의 시트 (47.3-1, "보내지 않는 것"은 designer 36aee3a에서 고침) */
export const AI_SHEET = {
  sheetTitle: "몸 정보 AI 전송 동의",
  title: "대화에서 몸 정보를 쓰기 전에",
  outdatedTitle: OUTDATED_TITLE,
  body: "말로 시키기로 몸 정보를 넣거나 하루 기준을 다시 계산하려면, 집밥에 저장된 몸 정보를 미국의 AI 회사 Anthropic의 AI가 읽어야 합니다. 몸 정보 저장 동의, AI 사용 동의와 따로 아래 내용에 동의해 주세요.",
  rows: [
    {
      label: "보내는 것",
      value:
        "저장된 몸 정보(태어난 해, 계산에 쓰는 성별, 키, 활동량, 근력 운동 여부, 목표와 목표 날짜, 직접 넣은 기초대사량과 잰 날)와 직접 넣은 최근 몸무게 기록·골격근량",
    },
    {
      label: "보내지 않는 것",
      value:
        "건강 앱에서 가져온 몸무게·체지방률·키와, 그 값으로 계산한 숫자. 다만 하루 기준으로 저장한 값은 다른 설정처럼 AI가 읽습니다.",
    },
    { label: "받는 곳", value: "Anthropic (미국)" },
    {
      label: "언제",
      value:
        "말로 시키기를 쓸 때마다. 몸 정보와 상관없는 일을 시켜도 AI가 식단·설정과 함께 읽습니다.",
    },
  ],
  note: "동의하지 않아도 몸 정보 화면에서 몸 정보 넣기, 기준 추천과 다시 계산, 몸무게 기록은 모두 됩니다. 동의는 설정 > 몸 정보에서 언제든 거둘 수 있고, 거두면 그 뒤로 보내지 않습니다. 이미 보낸 내용은 처리방침에 적힌 대로 처리됩니다.",
  /** 설정에서 */
  agree: "동의하고 켜기",
  /** 대화에서 (47.3-2) */
  agreeInTalk: "동의하고 이어 말하기",
} as const;

/** 동의 문구가 옛것·서버가 그 버전을 받지 않음 (47.1) */
export const BODY_OUTDATED_ALERT = {
  title: "앱을 업데이트해 주세요",
  body: "몸 정보 동의 문구가 바뀌어 이 버전의 앱으로는 동의할 수 없습니다. App Store에서 집밥을 업데이트한 뒤 다시 해 주세요. 하루 기준 직접 넣기와 식단·장보기·레시피는 지금처럼 쓸 수 있습니다.",
  ok: "확인",
} as const;

/** 동의 저장 실패 (47.2 동작) */
export const BODY_CONSENT_FAILED =
  "동의를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

/** 입구 (48.1) */
export const ENTRANCE_RECOMMEND = "몸 정보로 추천받기";
/** 온보딩 하루 영양 기준 꼬리말 끝에 더하는 문장 (48.1) */
export const ONBOARDING_ENTRANCE_NOTE =
  "키·몸무게·목표를 넣으면 계산해 추천합니다.";

/** 몸 정보 화면 (48.2) */
export const BODY_PROFILE_TITLE = "몸 정보";
export const STORAGE_OUTDATED_NOTICE =
  "몸 정보 저장 동의 문구가 바뀌었습니다. 다시 동의해야 새로 저장할 수 있습니다.";
export const AGREE_AGAIN = "다시 동의하기";

/** ① 없음 빈 상태 (48.2 상태 표) */
export const STORAGE_BLANK = {
  title: "몸 정보가 없습니다",
  body: "몸 정보를 넣으려면 먼저 몸 정보 저장에 동의해 주세요. 하루 기준은 설정에서 직접 넣을 수 있습니다.",
  action: "몸 정보 넣기",
} as const;

/** 동의 묶음 둘 (47.4) */
export const WITHDRAW = "동의 거두기";
export const STORAGE_GROUP = {
  header: "몸 정보 저장 동의",
  label: "저장",
  value: { agreed: "동의함", outdated: "다시 동의 필요" },
  footer: {
    agreed:
      "거두면 몸 정보와 몸무게 기록을 바로 지웁니다. 하루 기준과 AI 대화 기록은 남습니다.",
    /** 말로 시키기 기록 동의가 agreed·outdated (47.4 "말로 시키기 기록", F3-70 8번) */
    agreedLogKept:
      "거두면 몸 정보와 몸무게 기록을 바로 지웁니다. 하루 기준과 AI 대화 기록, 말로 시키기 기록은 남습니다.",
    outdated:
      "동의 문구가 바뀌었습니다. 다시 동의할 때까지 저장된 몸 정보는 볼 수 있지만 새로 저장할 수 없습니다.",
  },
} as const;
export const STORAGE_WITHDRAW_ALERT = {
  title: "몸 정보 저장 동의를 거둘까요?",
  body: "몸 정보와 몸무게 기록(건강 앱에서 가져온 기록 포함)이 바로 지워지고 되돌릴 수 없습니다. 몸 정보 AI 전송 동의도 함께 거둬집니다. 하루 기준과 AI 대화 기록은 그대로 남습니다. 지우기 전에 만든 암호화 백업에는 최대 90일 남을 수 있습니다.",
  /** 말로 시키기 기록 동의가 agreed·outdated면 셋째 문장만 다르다 (47.4, F3-70 8번) */
  bodyLogKept:
    "몸 정보와 몸무게 기록(건강 앱에서 가져온 기록 포함)이 바로 지워지고 되돌릴 수 없습니다. 몸 정보 AI 전송 동의도 함께 거둬집니다. 하루 기준과 AI 대화 기록, 말로 시키기 기록은 그대로 남습니다. 지우기 전에 만든 암호화 백업에는 최대 90일 남을 수 있습니다.",
  cancel: "취소",
  withdraw: "거두고 지우기",
} as const;
export const STORAGE_WITHDRAWING = "지우는 중…";
export const STORAGE_WITHDRAWN = "몸 정보와 몸무게 기록을 지웠습니다.";

export const AI_GROUP = {
  header: "몸 정보 AI 전송 동의",
  label: "AI로 보내기",
  value: {
    none: "동의 안 함",
    agreed: "동의함",
    agreedIdle: "동의함 · 지금은 보내지 않음",
    outdated: "다시 동의 필요",
  },
  footer: {
    none: "동의하면 말로 시키기로 몸 정보를 넣고 하루 기준을 다시 계산할 수 있습니다. 동의하지 않아도 이 화면에서는 모두 됩니다.",
    noneNoAiConsent: "먼저 설정 > AI에서 AI 사용에 동의해야 켤 수 있습니다.",
    agreed:
      "말로 시키기를 쓸 때마다 저장된 몸 정보와 직접 넣은 몸무게 기록이 Anthropic(미국)으로 갑니다. 건강 앱에서 가져온 값은 보내지 않습니다.",
    agreedIdle: "AI가 꺼져 있거나 AI 사용 동의가 없어 지금은 보내지 않습니다.",
    outdated: "동의 문구가 바뀌어 다시 동의할 때까지 보내지 않습니다.",
  },
} as const;
export const AI_WITHDRAW_ALERT = {
  title: "몸 정보 AI 전송 동의를 거둘까요?",
  body: "거두면 그 뒤로 말로 시키기에 몸 정보와 몸무게 기록을 보내지 않고, 대화로 몸 정보 일을 할 수 없습니다. 저장된 몸 정보와 몸무게 기록, 하루 기준은 그대로 남습니다. 이미 보낸 내용은 처리방침에 적힌 대로 처리됩니다.",
  cancel: "취소",
  withdraw: "거두기",
} as const;
export const AI_WITHDRAWING = "거두는 중…";
export const AI_AGREED = "동의했습니다.";
export const AI_WITHDRAWN = "동의를 거뒀습니다.";
export const AI_CONSENT_FIRST = "먼저 설정 > AI에서 AI 사용에 동의해 주세요.";

/** 거두기 실패 (47.4) */
export const WITHDRAW_FAILED =
  "동의를 거두지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
