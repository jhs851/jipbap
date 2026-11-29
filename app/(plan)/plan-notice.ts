/**
 * 식단 화면의 알림 줄에 보일 문구 (docs/design.md 1.9, 2.6). 거절 사유 코드로 문구를 고른다.
 */
import type {
  ConfirmWeekPlanResult,
  RegenerateWeekPlanResult,
  ReleaseMealOutResult,
  SaveMealOutResult,
  SaveMealSwapResult,
} from "@/domain/plan-change";
import type { Slot } from "@/domain/recipe";
import type { SnackChangeView } from "@/domain/week-plan-view";
import type { UnexpectedFailure } from "@/domain/write-result";
import type { MealOutKind } from "./meal-card";
import { MEAL_OUT_LABELS, SLOT_LABELS } from "./plan-format";

export type NoticeTone = "failure" | "warning" | "done";

export type PlanNotice = {
  tone: NoticeTone;
  text: string;
};

/** 저장이 예상 못 한 오류로 실패했을 때. 모든 화면이 이 한 문장을 쓴다 (1.9) */
export const SAVE_FAILED_NOTICE: PlanNotice = {
  tone: "failure",
  text: "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
};

/** 2.6 표의 "여기에 없는 거절". 장보기의 표에 없는 거절도 같은 문구다 (docs/api.md 17장) */
export const OTHER_REFUSAL_NOTICE: PlanNotice = {
  tone: "failure",
  text: "지금은 할 수 없는 동작입니다. 화면을 새로고침한 뒤 다시 시도해 주세요.",
};

const PAST_WEEK_NOTICE: PlanNotice = {
  tone: "failure",
  text: "지난 주는 보기 전용이라 바꿀 수 없습니다.",
};

export function regenerateNoticeOf(
  result: RegenerateWeekPlanResult | UnexpectedFailure,
): PlanNotice | null {
  if (result.ok) {
    if (result.missedDayCount === 0) return null;
    return {
      tone: "warning",
      text: `기준을 맞추지 못한 날이 ${result.missedDayCount}일 있습니다. 가장 가까운 메뉴로 채웠습니다. 요일 줄에 표시된 날을 확인해 주세요.`,
    };
  }
  switch (result.reason) {
    case "unexpected":
      return SAVE_FAILED_NOTICE;
    case "past_week":
      return PAST_WEEK_NOTICE;
    case "confirmed_week":
      return { tone: "failure", text: "확정한 주는 새로 짤 수 없습니다." };
    case "lunch_recipes_too_few":
      return {
        tone: "failure",
        text: "점심 레시피가 2개 이상 있어야 식단을 짤 수 있습니다. 레시피 화면에서 확인해 주세요.",
      };
    case "dinner_recipes_too_few":
      return {
        tone: "failure",
        text: "저녁 레시피가 2개 이상 있어야 식단을 짤 수 있습니다. 레시피 화면에서 확인해 주세요.",
      };
    case "not_enough_recipes":
      return {
        tone: "failure",
        text: "레시피가 모자라 식단을 짤 수 없습니다. 레시피 화면에서 활성 레시피를 확인해 주세요.",
      };
    default:
      return OTHER_REFUSAL_NOTICE;
  }
}

export function confirmNoticeOf(
  result: ConfirmWeekPlanResult | UnexpectedFailure,
): PlanNotice | null {
  if (result.ok) return null;
  switch (result.reason) {
    case "unexpected":
      return SAVE_FAILED_NOTICE;
    case "past_week":
      return PAST_WEEK_NOTICE;
    default:
      return OTHER_REFUSAL_NOTICE;
  }
}

/** 교체가 거절되거나 실패했을 때 시트 안 "지금 메뉴" 줄 아래에 보일 문구. 성공이면 null */
export function swapFailureNoticeOf(
  result: SaveMealSwapResult | UnexpectedFailure,
): PlanNotice | null {
  if (result.ok) return null;
  switch (result.reason) {
    case "unexpected":
      return SAVE_FAILED_NOTICE;
    case "past_week":
      return PAST_WEEK_NOTICE;
    case "not_a_candidate":
      return {
        tone: "failure",
        text: "이 메뉴로는 바꿀 수 없습니다. 식단이 달라졌습니다. 시트를 닫고 다시 열어 주세요.",
      };
    default:
      return OTHER_REFUSAL_NOTICE;
  }
}

/** 교체로 간식이 함께 바뀌었을 때 간식 카드 안에 보일 알림 (2.6 끼니 교체 5번) */
export function swapSnackNoticeOf(
  slot: Slot,
  snackChange: SnackChangeView,
): PlanNotice {
  return {
    tone: "warning",
    text: `${SLOT_LABELS[slot]}을 바꾸면서 간식도 바뀌었습니다: ${snackChange.from.name} → ${snackChange.to.name}`,
  };
}

/**
 * 외식·스킵을 해제하면서 간식이 함께 바뀌었을 때 간식 카드 안에 보일 알림 (2.6 외식·스킵 4번).
 * 예: "저녁 외식을 해제하면서 간식도 바뀌었습니다: 셰이크 1스쿱 + 삶은 계란 → 셰이크 2스쿱 + 바나나"
 */
export function releaseSnackNoticeOf(
  slot: Slot,
  releasedKind: MealOutKind,
  snackChange: SnackChangeView,
): PlanNotice {
  return {
    tone: "warning",
    text: `${SLOT_LABELS[slot]} ${MEAL_OUT_LABELS[releasedKind]}을 해제하면서 간식도 바뀌었습니다: ${snackChange.from.name} → ${snackChange.to.name}`,
  };
}

/** 외식·스킵 표시가 거절되거나 실패했을 때 그 카드 안에 보일 문구. 성공이면 null */
export function markOutNoticeOf(
  result: SaveMealOutResult | UnexpectedFailure,
): PlanNotice | null {
  if (result.ok) return null;
  switch (result.reason) {
    case "unexpected":
      return SAVE_FAILED_NOTICE;
    case "past_week":
      return PAST_WEEK_NOTICE;
    default:
      return OTHER_REFUSAL_NOTICE;
  }
}

/** 외식·스킵 해제의 결과를 그 카드 안에 보일 문구로 (2.6 외식·스킵 4·5번) */
export function releaseNoticeOf(
  result: ReleaseMealOutResult | UnexpectedFailure,
): PlanNotice {
  if (result.ok) {
    return result.verdict.status === "missed"
      ? {
          tone: "warning",
          text: `메뉴를 다시 넣었습니다: ${result.recipe.name}. 이 날은 하루 기준을 맞추지 못했습니다.`,
        }
      : { tone: "done", text: `메뉴를 다시 넣었습니다: ${result.recipe.name}` };
  }
  switch (result.reason) {
    case "unexpected":
      return SAVE_FAILED_NOTICE;
    case "past_week":
      return PAST_WEEK_NOTICE;
    case "no_recipe_fits":
      return {
        tone: "failure",
        text: "넣을 수 있는 메뉴가 없어 해제하지 못했습니다. 앞뒤 날이나 같은 날 다른 끼니의 메뉴를 교체한 뒤 다시 시도해 주세요.",
      };
    default:
      return OTHER_REFUSAL_NOTICE;
  }
}
