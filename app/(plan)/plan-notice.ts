/**
 * 식단 화면의 알림 줄에 보일 문구 (docs/design.md 1.9, 2.6). 거절 사유 코드로 문구를 고른다.
 */
import type {
  ConfirmWeekPlanResult,
  RegenerateWeekPlanResult,
} from "@/domain/plan-change";
import type { UnexpectedFailure } from "@/domain/write-result";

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

/** 2.6 표의 "여기에 없는 거절" */
const OTHER_REFUSAL_NOTICE: PlanNotice = {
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
