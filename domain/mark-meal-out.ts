/**
 * 칸 하나를 외식/스킵으로 표시한다 (규칙 7).
 * 그 칸만 비우고 나머지 칸은 건드리지 않는다. 나머지를 다시 짜는 것은 v2 범위다 (B-11 5번).
 */
import type { FixedMeal, MealRef, PlanItem, WeekPlan } from "./plan.ts";

export type MarkMealOutResult =
  | { ok: true; plan: WeekPlan }
  /** cheat_cell: 치팅 칸은 외식/스킵으로 바꿀 수 없다. */
  | { ok: false; reason: "cheat_cell" };

function isSameMeal(item: PlanItem, target: MealRef): boolean {
  return item.date === target.date && item.slot === target.slot;
}

/**
 * 표시한 새 식단을 돌려준다. 받은 식단은 바꾸지 않는다.
 * 식단에 없는 칸을 가리키면 넘긴 쪽의 실수이므로 오류를 던진다.
 */
export function markMealOut(
  plan: WeekPlan,
  target: MealRef,
  kind: FixedMeal["kind"],
): MarkMealOutResult {
  const current = plan.items.find((item) => isSameMeal(item, target));
  if (current === undefined) {
    throw new Error(`식단에 없는 칸이다: ${target.date} ${target.slot}`);
  }
  if (current.kind === "cheat") return { ok: false, reason: "cheat_cell" };

  const marked: PlanItem = { ...target, kind, recipeId: null };
  return {
    ok: true,
    plan: {
      ...plan,
      items: plan.items.map((item) => (item === current ? marked : item)),
    },
  };
}
