/**
 * 할 수 없는 것(사유)과 적용 때 거절된 줄의 문구 (docs/design-v2.md 16.6, 16.12-1, 18.3).
 * 문구 앞의 `{…}` 자리: 끼니(`수 12.9 저녁`), 주(`12.7(월) ~ 12.13(일)`), 문장 조각(`"…"`). 없으면 앞자리 없이 문구만.
 */
import type { AssistantProposalNote } from "../../../domain/assistant-action.ts";
import type { Slot } from "../../../domain/recipe.ts";
import {
  formatDayShort,
  formatWeekRange,
  SLOT_LABELS,
} from "../plan/plan-format";
import { NO_RECIPE_FITS, refusalMessage } from "../plan/plan-messages";
import { bodyReasonMessage } from "./assistant-body-reasons";
import { ingredientChatReasonMessage } from "./assistant-ingredient-reasons";
import {
  ANSWER_UNVERIFIED,
  LEFTOVER_FALLBACK_TEXTS,
  LINK_BLOCKED,
  LINK_UNREADABLE,
  NOT_A_RECIPE,
  NOT_TWO_MEAL,
  NOT_UNDERSTOOD,
  newIngredientTitle,
  UNANSWERABLE,
} from "./assistant-messages";
import { settingsReasonMessage } from "./assistant-settings-reasons";

/** 문구 앞자리를 고르는 데 쓰는 값 */
export type ReasonSubject = {
  date: string | null;
  slot: Slot | null;
  weekStart: string | null;
  quote: string | null;
  /** 설정·레시피 줄의 사유가 싣는 값 (18.1, api-v2 10.12) */
  candidates?: AssistantProposalNote["candidates"];
  fieldErrors?: AssistantProposalNote["fieldErrors"];
  currentValues?: AssistantProposalNote["currentValues"];
  /** 거절된 할 일의 종류와 남은 끼니 넣기의 넣으려던 칸 (api-v3 7.4). 같은 사유 코드를 가르고 남은 끼니 문구의 앞자리에 쓴다 */
  actionType?: AssistantProposalNote["actionType"];
  /** 적용 거절된 몸 정보 저장 줄의 바뀐 뒤 목표 종류 (양 칸 required의 빼고/늘리고, design-v3 50.3) */
  goalKind?: "lose" | "gain" | "maintain" | null;
  targetDate?: string | null;
  targetSlot?: Slot | null;
};

/** 남은 끼니 넣기의 거절 (v2 16.6 "남은 끼니 거절의 앞자리") */
const LEFTOVER_TARGET_REASONS = new Set([
  "other_week",
  "not_after_first_meal",
  "not_lunch_dinner",
  "not_recipe_cell",
]);

/**
 * 남은 끼니 넣기 거절 문구. 앞자리는 넣으려던 칸, 만든 끼니(처음 끼니)는 비교가 이유일 때 괄호 안에.
 * 넣으려던 칸이 오지 않으면 `{처음 끼니} 남은 끼니: …`. 남은 끼니 사유가 아니면 null
 */
function leftoverReasonMessage(
  reason: string,
  subject: ReasonSubject,
): string | null {
  if (!LEFTOVER_TARGET_REASONS.has(reason)) return null;
  // not_recipe_cell은 평가·교체 거절과 같은 코드라 할 일 종류로 가른다. 나머지 셋은 남은 끼니 넣기에서만 온다
  const isLeftover =
    subject.actionType === "place_leftover" ||
    (reason !== "not_recipe_cell" && subject.actionType == null);
  if (!isLeftover) return null;
  const first =
    subject.date !== null && subject.slot !== null
      ? mealLabel(subject.date, subject.slot)
      : null;
  const target =
    subject.targetDate != null && subject.targetSlot != null
      ? mealLabel(subject.targetDate, subject.targetSlot)
      : null;
  if (target === null) {
    const prefix = first === null ? null : `${first} 남은 끼니`;
    return withColon(prefix, LEFTOVER_FALLBACK_TEXTS[reason] ?? "");
  }
  const made = first === null ? "만든 끼니" : `만든 끼니(${first})`;
  switch (reason) {
    case "other_week":
      return `${target}: 남은 끼니는 ${made}와 같은 주에만 넣을 수 있습니다.`;
    case "not_after_first_meal":
      return `${target}: 남은 끼니는 ${made}보다 뒤의 칸에만 넣을 수 있습니다.`;
    case "not_lunch_dinner":
      return `${target}: 남은 끼니는 점심·저녁 칸에만 넣을 수 있습니다.`;
    default:
      return `${target}: 외식·스킵·치팅 칸이라 남은 끼니를 넣을 수 없습니다.`;
  }
}

export function mealLabel(date: string, slot: Slot): string {
  return `${formatDayShort(date)} ${SLOT_LABELS[slot]}`;
}

function subjectOf(subject: ReasonSubject, today: string): string | null {
  // 적용 때 거절된 새 재료 줄의 앞자리 `새 재료 만들기: {간장}` (design-v3 57.4)
  if (subject.actionType === "create_ingredient" && subject.quote !== null) {
    return newIngredientTitle(subject.quote);
  }
  if (subject.date !== null && subject.slot !== null) {
    return mealLabel(subject.date, subject.slot);
  }
  if (subject.weekStart !== null) {
    return formatWeekRange(subject.weekStart, today);
  }
  return null;
}

/** "{…}: 문구" (앞자리가 없으면 문구만) */
function withColon(prefix: string | null, text: string): string {
  return prefix === null ? text : `${prefix}: ${text}`;
}

/** "{…}은 …" (앞자리가 없으면 "은" 뒤만) */
function withTopic(prefix: string | null, rest: string): string {
  return prefix === null ? rest : `${prefix}은 ${rest}`;
}

/** 레시피 초안의 링크를 읽지 못함 (19.4, api-v2 10.13) */
const LINK_UNREADABLE_REASONS = new Set([
  "link_unreadable",
  "timeout",
  "too_many_redirects",
  "too_large",
  "unsupported_content",
]);
const LINK_BLOCKED_REASONS = new Set(["invalid_url", "blocked_address"]);

const RECIPES_TOO_FEW = new Set([
  "lunch_recipes_too_few",
  "dinner_recipes_too_few",
  "not_enough_recipes",
]);

/**
 * 사유 하나의 문구. 목록을 만들 때의 사유와 적용 때 거절된 줄의 사유가 같은 표를 쓴다 (16.6).
 * out_of_scope는 화면 안내 문장이 붙어 assistant-note-row가 따로 만든다.
 */
export function reasonMessage(
  reason: string,
  subject: ReasonSubject,
  today: string,
): string {
  // 몸 정보 사유가 먼저 (already_set·invalid_input은 설정 줄과 같은 코드라 할 일 종류로 가른다, design-v3 50.4)
  const bodyText = bodyReasonMessage(reason, subject, today);
  if (bodyText !== null) return bodyText;
  const ingredientText = ingredientChatReasonMessage(reason, subject);
  if (ingredientText !== null) return ingredientText;
  const settingsText = settingsReasonMessage(reason, subject);
  if (settingsText !== null) return settingsText;
  const leftoverText = leftoverReasonMessage(reason, subject);
  if (leftoverText !== null) return leftoverText;
  const prefix = subjectOf(subject, today);
  const quoted = subject.quote === null ? null : `"${subject.quote}"`;
  switch (reason) {
    case "not_understood":
      return withColon(quoted, NOT_UNDERSTOOD);
    case "no_candidates":
      return withColon(
        prefix,
        "바꿀 수 있는 메뉴가 없습니다. 이틀 연속 금지, 같은 날 단백질 겹침, 하루 기준을 모두 지키는 다른 메뉴가 없습니다.",
      );
    case "not_a_candidate":
      return withColon(
        prefix,
        // 서버가 메뉴 이름을 주지 않으므로 이름 없이 쓴다 (16.6, 2026-11-30 고침)
        "말한 메뉴로는 바꿀 수 없습니다. 이틀 연속 같은 메뉴가 되거나, 같은 날 단백질이 겹치거나, 하루 기준에서 멀어집니다.",
      );
    case "cheat_cell":
      return withTopic(
        prefix,
        "치팅밀이라 바꿀 수 없습니다. 치팅 요일과 끼니는 설정에서 바꿉니다.",
      );
    case "past_week":
      return withTopic(prefix, "지난 주라 바꿀 수 없습니다.");
    case "no_plan":
      return withColon(
        prefix,
        "이 주는 아직 식단이 없습니다. 식단 화면에서 새로 짜기를 먼저 해 주세요.",
      );
    case "too_far_ahead":
      return withColon(
        prefix,
        // B-7: 4주 뒤의 주까지 (api-v2 4.8 REMEMBER_WEEKS_AHEAD, 16.6)
        "식단이 없는 주는 4주 뒤까지만 기억해 둘 수 있습니다.",
      );
    case "confirmed_week":
      return "확정한 주는 새로 짤 수 없습니다.";
    case "not_marked_out":
      return withTopic(prefix, "외식·스킵이 아니라 해제할 것이 없습니다.");
    case "no_recipe_fits":
      return withColon(prefix, NO_RECIPE_FITS);
    case "not_on_shopping_list":
      return subject.quote === null
        ? "말한 품목이 이 주 장보기 목록에 없습니다."
        : `${subject.quote}: 이 주 장보기 목록에 없는 품목입니다.`;
    case "no_confirmed_plan":
      return "이 주는 확정한 식단이 없어 장보기 목록이 없습니다.";
    case "future_meal":
      return withColon(prefix, "아직 지나지 않은 끼니는 평가할 수 없습니다.");
    case "snack_not_rated":
      return "간식은 평가하지 않습니다.";
    case "not_recipe_cell":
      return withColon(prefix, "외식·스킵한 끼니는 평가할 수 없습니다.");
    case "changed_since_proposal":
      return withColon(
        prefix,
        "목록을 만든 뒤 식단이 바뀌어 적용하지 않았습니다. 다시 말해 주세요.",
      );
    case "out_kind_not_chosen":
      return "외식인지 스킵인지 고르지 않은 줄이 있습니다.";
    case "unanswerable_question":
      return UNANSWERABLE;
    case "answer_unverified":
      return ANSWER_UNVERIFIED;
    case "no_recipe_steps":
      // quote는 서버가 찾은 레시피 이름 (22.2, api-v2 10.11). 레시피 화면으로 가기 단추가 붙는다
      return `${subject.quote ?? "그 레시피"}에 적어 둔 만드는 법이 없습니다. 레시피 화면에서 적어 둘 수 있습니다.`;
    case "not_a_recipe":
      return NOT_A_RECIPE;
    case "not_two_meal":
      // 앞자리는 처음 끼니 칸 (이유가 만든 메뉴에 있다, v2 16.6)
      return withColon(prefix, NOT_TWO_MEAL);
    default:
      if (LINK_UNREADABLE_REASONS.has(reason)) return LINK_UNREADABLE;
      if (LINK_BLOCKED_REASONS.has(reason)) return LINK_BLOCKED;
      if (RECIPES_TOO_FEW.has(reason)) {
        // 새로 짜기 줄만 거절된 경우: 앞자리 `{주} 새로 짜기: ` (16.12-1)
        const text = refusalMessage(reason);
        return prefix === null ? text : `${prefix} 새로 짜기: ${text}`;
      }
      return withColon(prefix, "지금은 할 수 없는 동작입니다.");
  }
}
