/**
 * 교체·외식·스킵이 두 끼 칸을 건드렸을 때의 칸 안 알림 (design-v3 38.3).
 * - 남은 끼니 칸을 바꿈: 그 칸은 보통 칸이 되고, 완료 알림에 "{처음 끼니} 메뉴의 남은 한 끼는 다시 넣을 수 있습니다."
 * - 처음 끼니를 바꿈(서버가 leftoverRefill을 줌): 처음 끼니 칸 안에 "남은 끼니로 넣었던 {칸}에는 새 메뉴를 넣었습니다: {메뉴}".
 *   맞는 메뉴가 없어 원래 메뉴를 그대로 두었으면(recipe null) "…은 맞는 새 메뉴가 없어 {메뉴}를 그대로 두었습니다."
 */
import type { QueryClient } from "@tanstack/react-query";
import type { MealRef } from "../../../domain/plan.ts";
import type { LeftoverRefillView } from "../../../domain/plan-change.ts";
import type { WeekPlanView } from "../../../domain/week-plan-view.ts";
import {
  leftoverKeptNotice,
  leftoverRefilledNotice,
  leftoverReopenedSentence,
} from "./leftover-messages";
import type { Notice } from "./plan-notices-context";
import { weekPlanQueryKey } from "./use-week-plan";

/** 바꾸기 전(캐시에 든 주 식단)의 그 칸 */
export type CellBefore = {
  /** 남은 끼니 칸이면 그 처음 끼니, 아니면 null */
  reopenedFrom: MealRef | null;
  /** 그 칸의 메뉴 이름 (처음 끼니면 남은 끼니 칸도 같은 메뉴). 레시피 칸이 아니면 null */
  menuName: string | null;
  /** 확정한 주인가 (알림에 장보기 문장을 붙인다) */
  confirmed: boolean;
};

export function cellBefore(
  queryClient: QueryClient,
  weekStart: string,
  cell: MealRef,
): CellBefore {
  const view = queryClient.getQueryData<WeekPlanView>(
    weekPlanQueryKey(weekStart),
  );
  const meal = view?.plan?.days
    .find((day) => day.date === cell.date)
    ?.meals.find((candidate) => candidate.slot === cell.slot);
  const recipe = meal?.kind === "recipe" ? meal : null;
  return {
    reopenedFrom:
      recipe?.leftover?.role === "leftover" ? recipe.leftover.of : null,
    menuName: recipe?.recipe.name ?? null,
    confirmed: view?.plan?.status === "confirmed",
  };
}

/** 바꾼 칸 안에 둘 알림. 없으면 null */
export function leftoverChangeNotice(
  before: CellBefore,
  refill: LeftoverRefillView | undefined,
): Notice | null {
  if (refill !== undefined) {
    return {
      kind: "notice",
      text:
        refill.recipe !== null
          ? leftoverRefilledNotice(refill, refill.recipe.name)
          : leftoverKeptNotice(refill, before.menuName ?? "", before.confirmed),
    };
  }
  if (before.reopenedFrom !== null) {
    return {
      kind: "done",
      text: leftoverReopenedSentence(before.reopenedFrom),
    };
  }
  return null;
}
