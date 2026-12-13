/**
 * AI 꺼짐·첫 사용 동의 문구 (docs/design-v2/07-assistant.md 14장, docs/design-v3/03-ai-consent.md 33장). 명세의 굵은 글자 그대로다.
 * `{운영자}`는 auth-messages의 OPERATOR.
 */
import { OPERATOR } from "../auth/auth-messages";

/**
 * 이 앱에 든 동의 문구(33.2)의 버전. 동의할 때 서버의 aiConsent.version이 아니라 이 값을 보낸다 (설계 7.1, 33.3).
 * 33.2 문구를 바꾸면 이 값도 바꾼다 (서버를 먼저 바꾸는 순서는 33.6).
 * 2026-12-11: 사진으로 영양 채우기 (design-v3 60.6, B3-71). 서버는 1단계부터 이 버전을 받는다
 */
export const AI_CONSENT_TEXT_VERSION = "2026-12-11";

/** 꺼진 대화 막대 (14.3) */
export const DISABLED_BAR_LABEL = "말로 시키기 · 꺼짐";
export const DISABLED_BAR_READER = "말로 시키기, 꺼짐";
export const DISABLED_BAR_HINT = "두 번 탭하면 쓰는 방법이 나옵니다";
export const DISABLED_ALERT = {
  title: "말로 시키기가 꺼져 있습니다",
  body: `AI 기능은 ${OPERATOR}가 켜 준 사람만 쓸 수 있습니다. 쓰고 싶으면 ${OPERATOR}에게 요청해 주세요. 식단·장보기·레시피는 지금처럼 화면에서 할 수 있습니다.`,
  ok: "확인",
} as const;

/** 앱의 동의 문구가 옛것 (33.1) */
export const OUTDATED_ALERT = {
  title: "앱을 업데이트해 주세요",
  body: "AI 사용 동의 문구가 바뀌어 이 버전의 앱으로는 동의할 수 없습니다. App Store에서 집밥을 업데이트한 뒤 다시 해 주세요. 식단·장보기·레시피는 지금처럼 쓸 수 있습니다.",
  ok: "확인",
} as const;

/** 설정의 AI 묶음 (14.5) */
export const AI_GROUP_HEADER = "AI";
export const AI_ROW_LABEL = "말로 시키기";
export const AI_VALUE = {
  disabled: "꺼짐",
  required: "동의 전",
  enabled: "켜짐",
} as const;
export const AI_FOOTER = {
  disabled: `AI 기능은 ${OPERATOR}가 켜 준 사람만 쓸 수 있습니다. 쓰고 싶으면 ${OPERATOR}에게 요청해 주세요.`,
  required: `${OPERATOR}가 AI를 켜 두었습니다. 처음 쓰기 전에 내 문장과 식단이 어디로 가는지 확인하고 동의해 주세요.`,
  enabled:
    "내 문장과 이어 가는 대화, AI가 읽는 식단·평가·장보기 목록·기억해 둔 일정·레시피·설정(몸 정보 AI 전송에 동의했다면 몸 정보도), 사진으로 영양을 채울 때의 포장지 사진이 미국의 AI 회사 Anthropic으로 갑니다. 동의를 거두면 다시 동의할 때까지 AI를 쓰지 않습니다.",
} as const;
export const AGREE_AND_ENABLE = "동의하고 켜기";
export const WITHDRAW = "동의 거두기";
export const WITHDRAWING = "거두는 중…";
export const WITHDRAW_ALERT = {
  title: "AI 사용 동의를 거둘까요?",
  body: "거두면 말로 시키기와 사진으로 영양 채우기를 쓸 수 없고, 일요일 초안에서 싫어하는 재료를 AI로 거르지 않습니다. 이미 보낸 내용은 처리방침에 적힌 대로 처리됩니다. 다시 쓰려면 다시 동의하면 됩니다.",
  cancel: "취소",
  withdraw: "거두기",
} as const;
export const WITHDRAWN = "동의를 거뒀습니다.";
export const WITHDRAW_FAILED =
  "동의를 거두지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

/** 쓰는 중에 꺼지거나 동의가 필요해짐 (14.6) */
export const SHEET_AI_DISABLED = `${OPERATOR}가 AI를 꺼서 보내지 못했습니다. 쓰고 싶으면 ${OPERATOR}에게 요청해 주세요.`;
export const SHEET_CONSENT_REQUIRED =
  "AI 사용 동의가 필요합니다. 이 창을 닫고 말로 시키기를 다시 누르면 동의 화면이 나옵니다.";

/** 동의 시트 (33.2·33.3) */
export const CONSENT_SHEET_TITLE = "AI 사용 동의";
export const CONSENT_TITLE = "AI 기능을 쓰기 전에";
export const CONSENT_BODY =
  "말로 시키기와 사진으로 영양 채우기는 미국의 AI 회사 Anthropic의 AI를 씁니다. 쓰려면 아래 내용에 동의해 주세요.";
export const CONSENT_ROWS = [
  {
    label: "보내는 것",
    value:
      "내가 쓴 문장(붙여 넣은 레시피 글과 링크, 그 링크의 페이지에서 읽은 내용 포함), 그리고 AI가 일을 하려고 읽는 내 식단(끼니 평가 포함)·끼니 평가 기록·장보기 목록·기억해 둔 외식·건너뛰기 일정·레시피·재료·설정(영양 기준, 싫어하는 재료 문장 등). AI가 되물어 이어지는 대화에서는 그 대화의 앞부분(내 말과 AI의 말), 몸 정보 AI 전송에 따로 동의한 경우 저장된 몸 정보와 몸무게 기록(건강 앱에서 가져온 값은 빼고), 그리고 사진으로 영양 채우기에서 찍거나 고른 포장지 영양성분표 사진",
  },
  { label: "받는 곳", value: "Anthropic (미국)" },
  {
    label: "언제",
    value:
      "말로 시키기를 쓸 때(AI가 되물어 대화가 이어지면 주고받을 때마다), 일요일에 다음 주 초안에서 싫어하는 재료를 거를 때, 그리고 레시피 폼에서 사진으로 영양을 채울 때",
  },
  {
    label: "집밥에 남는 것",
    value:
      "AI가 되물어 이어진 대화는 내용(몸 이야기를 썼다면 그것도)이 몸 정보 저장 동의와 상관없이 설정 > AI > 대화 기록에 마지막으로 주고받은 때부터 90일 남습니다. 그 전에 직접 지울 수 있습니다. 아래 '말로 시키기 기록 남기기'를 켜면 한 번에 끝난 말로 시키기도 운영자가 읽는 기록으로 90일 남습니다. 보낸 사진은 집밥에 저장하지 않습니다.",
  },
] as const;
export const CONSENT_NOTE =
  "동의하지 않아도 식단·장보기·레시피·평가는 모두 쓸 수 있습니다. 동의는 설정의 AI에서 언제든 거둘 수 있습니다. 보관 기간과 처리 내용은 처리방침에 있습니다.";
export const AGREE_AND_USE = "동의하고 쓰기";
export const AGREEING = "동의하는 중…";
export const DISAGREE = "동의하지 않음";
export const CONSENT_FAILED =
  "동의를 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.";

/** 다시 동의 판 (design-v3 60.7). 판 1: 1단계 동안 사진으로 채우기에서만, 판 2: 3단계 뒤 아무 AI */
export const RECONSENT_TITLE = "AI 사용 동의 내용이 바뀌었습니다";
export const RECONSENT_BODY_PHOTO =
  "사진으로 영양 채우기가 생겨 보내는 것에 포장지 영양성분표 사진이 더해졌습니다. 사진을 보내려면 바뀐 내용에 다시 동의해 주세요. 말로 시키기는 지금처럼 쓸 수 있습니다.";
export const RECONSENT_BODY =
  "사진으로 영양 채우기가 생겨 보내는 것에 포장지 영양성분표 사진이 더해졌습니다. AI 기능을 계속 쓰려면 바뀐 내용에 다시 동의해 주세요.";
export const RECONSENT_CHANGED_ROW = {
  label: "바뀐 것",
  value:
    "보내는 것과 언제에 포장지 영양성분표 사진이 더해졌습니다. 사진은 집밥에 저장하지 않습니다.",
} as const;
export const AGREE_AND_CONTINUE = "동의하고 계속";
