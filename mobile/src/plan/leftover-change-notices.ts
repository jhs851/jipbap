/**
 * 교체·외식·스킵이 두 끼 칸을 건드렸을 때의 칸 안 알림 (design-v3 38.3).
 * - 남은 끼니 칸을 바꿈: 그 칸은 보통 칸이 되고, 완료 알림에 "{처음 끼니} 메뉴의 남은 한 끼는 다시 넣을 수 있습니다."
 * - 처음 끼니를 바꿈(서버가 leftoverRefill을 줌): 처음 끼니 칸 안에 "남은 끼니로 넣었던 {칸}에는 새 메뉴를 넣었습니다: {메뉴}"
 */
import type { QueryClient } from "@tanstack/react-query";
import type { MealRef } from "../../../domain/plan.ts";
import type { LeftoverRefillView } from "../../../domain/plan-change.ts";
import type { WeekPlanView } from "../../../domain/week-plan-view.ts";
import {
  leftoverRefilledNotice,
  leftoverReopenedSentence,
} from "./leftover-messages";
import type { Notice } from "./plan-notices-context";
import { weekPlanQueryKey } from "./use-week-plan";

/** 바꾸기 전(캐시에 든 주 식단)의 그 칸이 남은 끼니 칸이면 처음 끼니, 아니면 null */
export function leftoverSourceBefore(
  queryClient: QueryClient,
  weekStart: string,
  cell: MealRef,
): MealRef | null {
  const view = queryClient.getQueryData<WeekPlanView>(
    weekPlanQueryKey(weekStart),
  );
  const meal = view?.plan?.days
    .find((day) => day.date === cell.date)
    ?.meals.find((candidate) => candidate.slot === cell.slot);
  return meal?.kind === "recipe" && meal.leftover?.role === "leftover"
    ? meal.leftover.of
    : null;
}

/**
 * 바꾼 칸 안에 둘 알림. 없으면 null.
 * leftoverRefill이 와도 recipe가 null(넣을 메뉴가 없어 원래 메뉴의 보통 칸으로 남김)이면 명세에 문구가 없어 알리지 않는다.
 */
export function leftoverChangeNotice(
  reopenedFrom: MealRef | null,
  refill: LeftoverRefillView | undefined,
): Notice | null {
  if (refill?.recipe != null) {
    return {
      kind: "notice",
      text: leftoverRefilledNotice(refill, refill.recipe.name),
    };
  }
  if (reopenedFrom !== null) {
    return { kind: "done", text: leftoverReopenedSentence(reopenedFrom) };
  }
  return null;
}
