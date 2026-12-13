/**
 * 말로 시키기의 문구 (docs/design-v2.md 16장, 16.12-1, 18.3). 명세의 굵은 글자 그대로다.
 */
import type { Slot } from "../../../domain/recipe.ts";
import { formatMealRef } from "../plan/leftover-format";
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
/** 기억해 두기 줄의 자세한 줄 (16.5): 다음 주보다 뒤의 주도 기억하므로 주를 적는다 (B-7, 22.5) */
export function rememberDetail(weekRange: string): string {
  return `${weekRange} 식단은 아직 없습니다. 그 주 식단을 처음 만들 때(일요일 오후 3시 자동 초안 또는 새로 짜기) 이 끼니를 표시합니다.`;
}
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
/** 서버가 답의 숫자를 확인하지 못해 답을 버림 (18.3, answer_unverified) */
export const ANSWER_UNVERIFIED =
  "답을 확인하지 못해 보여 드리지 않았습니다. 질문을 조금 바꿔 다시 물어 주시거나, 식단·장보기·레시피 화면에서 직접 확인해 주세요.";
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

/** 설정·레시피 줄 (18.1) */
export const VALUE_NONE = "값 없음";
export const VALUE_EMPTY = "(비움)";
export const CARB_FAT_LINE_TITLES = {
  dailyCarbG: "탄수화물 참고값",
  dailyFatG: "지방 참고값",
} as const;
export const STAPLE_ADD_DETAIL = "장보기에서 수량 대신 재고 확인으로 나옵니다.";
export const STAPLE_REMOVE_DETAIL = "장보기에서 다시 수량으로 나옵니다.";
export const INGREDIENT_QUERY_DETAIL =
  "이 재료를 쓰는 모든 레시피의 장보기 링크에 적용됩니다.";
export const RECIPE_INACTIVE_DETAIL =
  "새로 짜기와 교체 후보에 나오지 않습니다. 이미 저장된 식단에는 그대로 남습니다.";
export const RECIPE_ACTIVE_DETAIL = "다시 새로 짜기와 교체 후보에 나옵니다.";
export const REMINDER_OFF_DETAIL =
  "시각은 그대로 남습니다. 다시 켜면 그 시각에 알립니다.";
export const LONG_TEXT_BEFORE = "지금";
export const LONG_TEXT_AFTER = "바꾼 뒤";
export const SETTINGS_LINES_FOOTER =
  "설정을 바꿔도 이미 만든 식단의 메뉴는 그대로입니다. 하루 상태는 바뀐 기준으로 바로 다시 판정됩니다.";

/** 설정·레시피 줄의 사유 (18.1) */
export const NOT_REMOVABLE_STAPLE = "기본 품목은 해제할 수 없습니다.";
export function recipeAmbiguous(quote: string, candidates: string): string {
  return `"${quote}"이 든 레시피가 여럿입니다: ${candidates}. 레시피 이름을 넣어 다시 말해 주세요.`;
}
export function recipeNotFound(quote: string): string {
  return `"${quote}" 레시피를 찾지 못했습니다. 레시피 화면에서 이름을 확인해 주세요.`;
}
export const SLOT_LOCKED =
  "레시피의 끼니(슬롯)는 바꿀 수 없습니다. 다른 끼니에 쓰려면 새 레시피로 추가해 주세요.";
export const NUTRITION_LOCKED =
  "재료의 영양 값은 고칠 수 없습니다. 공공 자료에서 온 고정 값입니다.";
export const REMINDER_LUNCH_RANGE =
  "점심 평가 요청 시각은 오전 11시부터 오후 4시 사이로 정할 수 있습니다.";
export const REMINDER_DINNER_RANGE =
  "저녁 평가 요청 시각은 오후 6시부터 오후 11시 30분 사이로 정할 수 있습니다.";
export const REMINDER_NOT_ON_STEP =
  "평가 요청 시각은 30분 단위로 정할 수 있습니다. 예: 오후 1시, 오후 1시 30분";
export const REMINDER_INVALID_TIME =
  "시각을 알아듣지 못했습니다. 예: 점심 평가 알림 1시로";
/** 18.1의 "{항목}은 이미 {값}입니다."에서 항목·값을 모를 때 (사유에 오지 않음, 보고) */
export const ALREADY_SET = "이미 그 값입니다.";
/** 레시피 수정 폼이 열려 있을 때 그 레시피를 적용으로 바꿈 (18.2) */
export const RECIPE_CHANGED_WHILE_EDITING =
  "말로 시키기로 이 레시피가 바뀌었습니다. 지금 폼의 값으로 저장하면 그 변경을 덮습니다. 뒤로 가서 다시 열면 바뀐 값이 보입니다.";
/** 재료를 찾지 못함 (18.1, 묶음 바 B3-64로 대화가 새 재료를 만들 수 있게 되어 고침, design-v3 57.3) */
export function ingredientNotFound(quote: string | null): string {
  const text =
    '재료를 찾지 못했습니다. 재료 이름을 확인해 다시 말해 주세요. 새로 만들려면 "새 재료로" 넣어 말해 주세요. 예: 간장 새 재료로 상시 재고에 넣어 줘';
  return quote === null ? text : `"${quote}" ${text}`;
}

/** 대화로 새 재료 만들기 줄 (design-v3 57.1·57.2) */
export function newIngredientTitle(name: string): string {
  return `새 재료 만들기: ${name}`;
}
export const NEW_INGREDIENT_NO_NUTRITION =
  "영양 값 없이 만들어져 재료로 계산에서 빠집니다. 영양 값을 넣으려면 이 줄을 빼고 레시피 폼에서 새 재료로 만들어 주세요.";
export const NEW_INGREDIENT_AFTER =
  "만든 뒤 카테고리는 바꿀 수 없습니다. 단위는 설정 > 재료 관리에서 바꿀 수 있습니다.";
export const NEW_INGREDIENT_LOCKED =
  "새 재료 줄을 빼 두어 이 줄도 함께 뺐습니다. 다시 넣으려면 새 재료 줄을 다시 넣어 주세요.";
/** 새 재료 사유 (57.3) */
const UNIT_CHOICES =
  "g·ml·개·모·봉·스쿱·쪽 가운데 하나로 말하거나, 단위 없이 말하면 분량 없음으로 만듭니다.";
export function unsupportedUnit(name: string | null, unit: string | null) {
  return name === null || unit === null
    ? `말한 단위는 쓸 수 없습니다. ${UNIT_CHOICES}`
    : `"${name}"의 단위로 "${unit}"은 쓸 수 없습니다. ${UNIT_CHOICES}`;
}
export function ingredientExists(name: string | null): string {
  const first =
    name === null
      ? "같은 이름의 재료가 이미 있어 새로 만들지 않았습니다."
      : `"${name}" 재료가 이미 있어 새로 만들지 않았습니다.`;
  return `${first} 단위는 설정 > 재료 관리에서 바꿀 수 있습니다. 이 재료로 할 일을 말해 주세요. 예: ${name ?? "간장"} 상시 재고에 넣어 줘`;
}

/** 묶음 가 대화 줄 (design-v3 38.9, 36장 "대화로 삭제") */
export function leftoverLineTitle(
  menuName: string,
  target: { date: string; slot: Slot },
): string {
  return `${menuName} 남은 끼니를 ${formatMealRef(target)}에 넣기`;
}
export const LEFTOVER_LINE_WARNINGS = {
  consecutive_days: "이틀 연속으로 먹게 됩니다.",
  same_day: "같은 날 두 번 먹게 됩니다.",
  replaces_two_meal: "다른 두 끼 메뉴가 빠집니다.",
} as const;
/** 이름을 모르면(앱이 레시피 목록을 아직 읽지 않음) "레시피" (18.1과 같은 대체) */
export function hideLineTitle(recipeName: string | null): string {
  return `${recipeName ?? "레시피"} 휴지통으로 옮기기`;
}
/** 남은 끼니 줄이 되지 못한 사유 중 두 끼 메뉴가 아님 (v2 16.6, 앞자리는 처음 끼니 칸) */
export const NOT_TWO_MEAL =
  "두 끼 메뉴가 아니라 넣을 남은 끼니가 없습니다. 두 끼 분량은 레시피 수정에서 켭니다.";
/** 넣으려던 칸이 오지 않았을 때의 남은 끼니 거절 (`{수 12.2 점심} 남은 끼니: …`, v2 16.6) */
export const LEFTOVER_FALLBACK_TEXTS: Record<string, string> = {
  other_week: "만든 끼니와 같은 주에만 넣을 수 있습니다.",
  not_after_first_meal: "만든 끼니보다 뒤의 칸에만 넣을 수 있습니다.",
  not_lunch_dinner: "점심·저녁 칸에만 넣을 수 있습니다.",
  not_recipe_cell: "외식·스킵·치팅 칸에는 넣을 수 없습니다.",
};
