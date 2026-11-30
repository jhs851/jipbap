/**
 * 주 안내 (docs/design-v2.md 2.3 "주 안내"): 동작의 결과가 아니라 그 주 식단에 붙은 사실을 알리는 줄.
 * 알림 줄 자리의 맨 위에 놓이고, 요일을 바꾸거나 동작을 해도 사라지지 않고 조건이 풀리면 사라진다.
 *
 * 1. 싫어하는 재료를 빼지 못한 초안 (`plan.dislikedNotExcluded`, B2-15 9·10번, D2-08 4번, F2-22 7번):
 *    그 주가 초안이고 값이 있을 때만. 확정하면 보이지 않고, 손으로 새로 짜면 서버가 값을 지운다.
 * 2. 표시하지 못한 기억 일정(17.5)은 F2-37에서 더한다.
 */
import type { WeekPlanView } from "../../../domain/week-plan-view.ts";

type DislikedNotExcluded = NonNullable<
  NonNullable<WeekPlanView["plan"]>["dislikedNotExcluded"]
>;

const DISLIKED_NOT_EXCLUDED: Record<DislikedNotExcluded, string> = {
  too_few_recipes:
    "일요일 자동 초안이 싫어하는 재료가 든 레시피를 빼면 레시피가 모자라서, 빼지 않고 만들었습니다. 훑어보고 바꿀 끼니는 교체해 주세요.",
  judge_failed:
    "일요일 자동 초안이 싫어하는 재료를 확인하지 못해, 빼지 않고 만들었습니다. 훑어보고 바꿀 끼니는 교체해 주세요.",
};

/** 그 주의 주 안내 글자들 (위에서 아래 순서). 없으면 빈 배열 */
export function weekGuidesOf(view: WeekPlanView | undefined): string[] {
  const plan = view?.plan;
  if (plan === null || plan === undefined || plan.status !== "draft") return [];
  return plan.dislikedNotExcluded === null
    ? []
    : [DISLIKED_NOT_EXCLUDED[plan.dislikedNotExcluded]];
}
