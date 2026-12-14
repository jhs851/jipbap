/**
 * 말로 시키기 기록 동의의 문구 (design-v3 33.2 6-1·33.3·33.9, v2 14.5 "말로 시키기 기록 묶음", F3-70).
 * 기록 문구 버전과 그 버전이 덮는 글(시트 칸 넷 + 설정 꼬리말)을 이 한 파일에 둔다 (33.9 "fe" 줄, AI 동의 문구와 같은 방식).
 * 한쪽을 고치면 다른 쪽도 고치고 버전을 올린다 (33.9 "문구 버전", 33.6의 세 단계).
 */

/** 앱에 든 기록 문구의 버전. 켤 때 서버 값이 아니라 이 값을 보낸다 (33.3, api-v3 19.5) */
export const LOG_CONSENT_TEXT_VERSION = "2026-12-11";

/** 스위치 라벨 (시트 6-1, 설정 칸) */
export const LOG_SWITCH_LABEL = "말로 시키기 기록 남기기";

/* ---- 시트 6-1 (33.2) ---- */

export const LOG_SHEET_HEADER = "선택 항목";
/** 스위치의 VoiceOver 이름·힌트 (6-1 VoiceOver) */
export const LOG_SHEET_SWITCH_READER = `${LOG_SWITCH_LABEL}, ${LOG_SHEET_HEADER}`;
export const LOG_SHEET_SWITCH_HINT =
  "켜고 동의하면 운영자가 읽는 기록이 90일 남습니다. 아래에 목적과 남는 것이 있습니다";

/** 기록 문구 `2026-12-11`의 칸 넷 (버전에 든다) */
export const LOG_CONSENT_ROWS = [
  {
    label: "목적",
    value:
      "말로 시키기가 잘못 알아듣거나 실패한 경우를 운영자가 읽고 고치는 데 씁니다.",
  },
  {
    label: "남는 것",
    value:
      "말로 시키기에 쓴 내 문장(붙여 넣은 글 포함, 몸 이야기를 썼다면 그것도), AI의 답과 AI가 한 일, 그 결과(실패했다면 이유)와 적용했는지. 몸 정보 값(몸무게·키·성별·활동량·목표 등)은 가립니다. 링크의 페이지 내용과 사진은 남기지 않습니다.",
  },
  { label: "기간", value: "남긴 때부터 90일이 지나면 저절로 지워집니다." },
  {
    label: "켜지 않으면",
    value:
      "켜지 않을 수 있고, 켜지 않아도 AI 기능은 모두 똑같이 쓸 수 있습니다. 기록은 AI 학습에 쓰지 않습니다. 설정의 AI에서 언제든 끌 수 있고, 끄면 그때까지의 기록을 바로 모두 지웁니다.",
  },
] as const;

/** 이미 켠 사람 (6-1 표 둘째 줄, 33.9 4번) */
export const LOG_ALREADY_ON_VALUE = "켜짐";
export const LOG_ALREADY_ON_NOTE =
  "이미 켜 두었습니다. 끄려면 설정의 AI에서 끄면 되고, 끄면 그때까지의 기록을 바로 모두 지웁니다.";

/** 앱의 기록 문구가 서버 것보다 옛것 (33.9 "보이는 때" 둘째 줄). 시트·설정 스위치 라벨 아래 */
export const LOG_APP_OUTDATED =
  "문구가 바뀌어 이 버전의 앱으로는 켤 수 없습니다. App Store에서 업데이트해 주세요.";

/** 기록 동의만 실패 (33.3) */
export const LOG_ONLY_FAILED = {
  first: "AI 사용 동의는 저장했습니다.",
  second: "말로 시키기 기록은 켜지 못했습니다.",
  offline: "인터넷 연결을 확인해 주세요.",
  last: "다시 켜거나 그대로 계속해 주세요.",
  /** 400 `invalid_input`: 스위치를 켤 수 없으니 "다시 켜거나"를 남기지 않는다 (33.3, 33.10 판단 3) */
  outdated:
    "AI 사용 동의는 저장했습니다. 이 버전의 앱으로는 말로 시키기 기록을 켤 수 없습니다. 기록 없이 계속하려면 계속을 눌러 주세요.",
} as const;
export const CONTINUE = "계속";

/* ---- 설정 기록 묶음 (v2 14.5) ---- */

/** 꼬리말 (기록 문구 `2026-12-11`, 시트 칸 넷과 같은 내용. 버전에 든다) */
export const LOG_SETTINGS_FOOTER =
  "켜면 말로 시키기 기록이 남고, 운영자가 읽고 말로 시키기가 잘못 알아듣거나 실패한 경우를 고치는 데 씁니다. 남는 것은 말로 시키기에 쓴 내 문장(붙여 넣은 글 포함, 몸 이야기를 썼다면 그것도), AI의 답과 AI가 한 일, 그 결과(실패했다면 이유)와 적용했는지입니다. 몸 정보 값(몸무게·키·성별·활동량·목표 등)은 가립니다. 링크의 페이지 내용과 사진은 남기지 않습니다. 남긴 때부터 90일이 지나면 저절로 지워집니다. 켜지 않을 수 있고, 켜지 않아도 AI 기능은 모두 똑같이 쓸 수 있습니다. 기록은 AI 학습에 쓰지 않습니다. 끄면 그때까지의 기록을 바로 모두 지웁니다.";

/** 상태 표의 더하는 글 (버전에 들지 않는다) */
export const LOG_OUTDATED_LABEL_NOTE =
  "문구가 바뀌어 멈췄습니다. 다시 켜면 이어서 남깁니다.";
export const LOG_OUTDATED_FOOTER_LEAD =
  "멈추기 전 기록은 남긴 때부터 90일이 지나면 지워집니다. 바로 지우려면 대화 기록에서 모두 지우기를 눌러 주세요.";
export const LOG_AI_DISABLED_FOOTER_LEAD =
  "AI 기능을 쓸 수 있을 때 켤 수 있습니다.";
export const LOG_AI_REQUIRED_FOOTER_LEAD =
  "AI 사용에 동의할 때 함께 켜거나, 동의한 뒤 여기서 켤 수 있습니다.";
export const LOG_AI_OFF_AGREED_FOOTER_LEAD =
  "AI를 쓰지 않는 동안에는 새 기록이 남지 않습니다.";

/** 켜기 실패 (14.5 켜기) */
export const LOG_ENABLE_FAILED =
  "기록을 켜지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
export const LOG_ENABLE_NEEDS_AI_CONSENT =
  "AI 사용 동의가 필요해 켜지 못했습니다.";
export const LOG_UPDATE_ALERT = {
  title: "앱을 업데이트해 주세요",
  body: "말로 시키기 기록 문구가 바뀌어 이 버전의 앱으로는 켤 수 없습니다. App Store에서 집밥을 업데이트한 뒤 다시 해 주세요.",
  ok: "확인",
} as const;

/** 끄기 (14.5 끄기) */
export const LOG_DISABLE_ALERT = {
  title: "말로 시키기 기록을 끌까요?",
  body: "끄면 지금까지 남은 말로 시키기 기록이 바로 모두 지워지고 되돌릴 수 없습니다. 대화 기록의 대화는 그대로입니다.",
  cancel: "취소",
  disable: "끄고 지우기",
} as const;
export const LOG_DISABLED_DONE = "말로 시키기 기록을 끄고 지웠습니다.";
export const LOG_DISABLE_FAILED =
  "기록을 끄지 못했습니다. 잠시 뒤 다시 시도해 주세요.";
