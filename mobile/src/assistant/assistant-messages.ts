/**
 * 말로 시키기의 문구 (docs/design-v2.md 16장, 16.12-1, 18.3). 명세의 굵은 글자 그대로다.
 */
import { formatNumber } from "../plan/plan-format";

export const SHEET_TITLE = "말로 시키기";

/** 탭마다 막대의 예시이자 입력칸의 안내 글자 (16.1) */
export const EXAMPLES = {
  plan: "예: 수요일 저녁 외식",
  shopping: "예: 계란이랑 두부 있어",
  recipes: "예: 닭갈비 추가해 줘",
  settings: "예: 칼로리 기준 2,000으로",
} as const;
export type AssistantTab = keyof typeof EXAMPLES;

export const BAR_HINT = "두 번 탭하면 입력 창이 열립니다";
export const LOCKED_BAR_LABEL = "말로 시키기 · 잠김";
export const LOCKED_BAR_READER = "말로 시키기, 잠김";
export const LOCKED_BAR_HINT = "두 번 탭하면 잠금을 푸는 방법이 나옵니다";

/** 입력칸 (16.2, 16.12-1) */
export const DICTATION_HELP = "키보드의 마이크를 눌러 말로 넣을 수도 있습니다.";
export const MAX_TEXT_LENGTH = 4000;
/** 이 글자 수를 넘으면 미리 글자 수를 보인다 */
export const COUNT_FROM = 3800;
export function tooLongNotice(count: number): string {
  return `4,000자까지 보낼 수 있습니다. 지금 ${formatNumber(count)}자입니다.`;
}
export function countNotice(count: number): string {
  return `${formatNumber(count)} / 4,000자`;
}

/** 기다리는 동안과 실패 (16.3, 16.12-1) */
export const WAITING = "알아듣는 중…";
export const WAITING_SLOW = "알아듣는 중… 조금 더 걸립니다.";
export const READING_LINK = "링크를 읽는 중…";
export const READING_LINK_SLOW = "링크를 읽는 중… 조금 더 걸립니다.";
/** 5초가 지나면 진행 알림 글이 바뀐다 (16.3) */
export const SLOW_AFTER_MS = 5000;
export const STOP_WAITING = "그만두기";
export const AI_FAILED =
  "알아듣지 못했습니다. 잠시 뒤 다시 보내 주세요. 식단·장보기·레시피 화면에서 직접 바꿀 수도 있습니다.";
export const TOO_MANY_STEPS =
  "한 번에 하기에는 일이 많습니다. 두세 개씩 나눠서 다시 말해 주세요.";
export const TEXT_TOO_LONG = "글이 너무 깁니다. 줄여서 다시 보내 주세요.";

/** 결과 영역 (16.4, 16.5, 18.3) */
export const RESULT_HEADER = "이렇게 바꿀까요?";
export const NOTES_HEADER = "할 수 없는 것";
export const ANSWER_HEADER = "답";
export const ANSWER_BEFORE_APPLY = "답은 적용하기 전 식단 기준입니다.";
export const CHOOSE_OUT_KIND = "외식인지 스킵인지 골라 주세요.";
export const OUT_KIND_LABELS = { eat_out: "외식", skip: "스킵" } as const;
export const CHOOSE_OUT_KIND_TITLE = "외식·스킵 고르기";
export const REGENERATE_AFTER_EXCEPTIONS_TITLE = "나머지를 새로 짭니다";
export const REGENERATE_AFTER_EXCEPTIONS_DETAIL =
  "교체해 둔 끼니도 바뀝니다. 위 줄의 끼니, 외식·스킵·치팅 칸, 오늘보다 앞선 날은 그대로입니다.";
export const KEEPS_OUT_MEALS = "외식·스킵으로 표시한 끼니는 그대로 남습니다.";
export const CONFIRM_DETAIL = "확정하면 장보기 목록이 만들어집니다.";
export const REMEMBER_DETAIL =
  "다음 주 식단은 아직 없습니다. 식단을 처음 만들 때(일요일 오후 3시 자동 초안 또는 새로 짜기) 이 끼니를 표시합니다.";
export const REGENERATE_LOCKED =
  "빼 둔 줄이 있어 새로 짜기도 함께 뺐습니다. 다시 넣으려면 빼 둔 줄을 다시 넣어 주세요.";
export function changedCellsShow(count: number): string {
  return `바뀌는 칸 ${count}개 보기`;
}
export const CHANGED_CELLS_HIDE = "바뀌는 칸 접기";
export function missedDaysWillAppear(count: number): string {
  return `기준을 맞추지 못하는 날이 ${count}일 생깁니다.`;
}
export function snackWillChange(from: string, to: string): string {
  return `간식도 바뀝니다: ${from} → ${to}`;
}

/** 적용 막대 (16.7, 16.8) */
export const CANCEL = "취소";
export function applyLabel(count: number): string {
  return `적용 (${count})`;
}
export const APPLYING = "적용하는 중…";
export const RESEND = "다시 보내기";
export function applyGuide(count: number): string {
  return `${count}줄을 적용합니다.`;
}
export function unchosenGuide(count: number): string {
  return `외식·스킵을 고르지 않은 줄이 ${count}개 있습니다.`;
}
export const NOTHING_INCLUDED = "적용할 줄을 하나 이상 넣어 주세요.";
export const REJECTED_CHANGED =
  "적용하지 않았습니다. 목록을 만든 뒤 식단이 바뀌었습니다. 같은 문장을 다시 보내 새 목록을 받아 주세요.";
export const REJECTED_OTHER =
  "적용하지 않았습니다. 표시한 줄을 빼고 다시 적용하거나 다시 말해 주세요.";
export function appliedNotice(count: number): string {
  return `적용했습니다. ${count}줄이 바뀌었습니다.`;
}
export const REMEMBERED_NOTICE =
  "기억해 두었습니다. 다음 주 식단을 만들 때 표시합니다.";

/** out_of_scope의 화면 안내 (16.12-1) */
export const SCREEN_HINTS = {
  plan: {
    sentence: "식단 화면에서 할 수 있습니다.",
    button: "식단 화면으로 가기",
  },
  shopping: {
    sentence: "장보기 화면에서 할 수 있습니다.",
    button: "장보기 화면으로 가기",
  },
  recipes: {
    sentence: "레시피 화면에서 할 수 있습니다.",
    button: "레시피 화면으로 가기",
  },
  settings: {
    sentence: "설정 화면에서 할 수 있습니다.",
    button: "설정 화면으로 가기",
  },
} as const;
export const OUT_OF_SCOPE = "이 일은 말로 시킬 수 없습니다.";
export const OUT_OF_SCOPE_NO_SCREEN =
  "지금은 끼니의 외식·스킵·교체·해제, 새로 짜기·확정, 장보기 집에 있음, 평가를 말로 시킬 수 있습니다.";
export const NOT_UNDERSTOOD =
  "무엇을 할지 알아듣지 못했습니다. 날짜와 끼니를 넣어 다시 말해 주세요. 예: 수요일 저녁 외식";
export const UNANSWERABLE =
  "앱에 있는 식단·장보기·레시피·설정·평가·기억해 둔 일정에 대해서만 답할 수 있습니다.";

/** 레시피 초안 (19.2, 19.4) */
export const RECIPE_DRAFT_BLOCKED =
  "레시피 탭에 저장하지 않은 입력이 있어 초안을 열지 않았습니다. 그 입력을 저장하거나 버린 뒤 다시 보내 주세요.";
export const LINK_UNREADABLE =
  "링크의 내용을 읽지 못했습니다. 레시피 글을 복사해 붙여 넣어 주세요.";
export const LINK_BLOCKED =
  "이 주소는 열 수 없습니다. 레시피 글을 복사해 붙여 넣어 주세요.";
export const NOT_A_RECIPE =
  "이 글에서 재료와 분량을 찾지 못했습니다. 메뉴 이름으로 말하거나 재료가 적힌 글을 붙여 넣어 주세요.";

