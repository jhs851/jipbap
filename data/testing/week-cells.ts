/** 테스트에서 화면용 주간 식단을 21칸의 평평한 목록으로 풀어 비교하기 쉽게 한다. */
import type { PlanItem } from "../../domain/plan.ts";
import type { WeekPlanView } from "../../domain/week-plan-view.ts";

export function cellsOf(view: WeekPlanView): PlanItem[] {
  if (view.plan === null) throw new Error(`${view.weekStart} 주에 식단이 없다`);
  return view.plan.days.flatMap((day) =>
    day.meals.map(
      (meal): PlanItem =>
        meal.kind === "recipe"
          ? {
              date: meal.date,
              slot: meal.slot,
              kind: "recipe",
              recipeId: meal.recipe.id,
            }
          : {
              date: meal.date,
              slot: meal.slot,
              kind: meal.kind,
              recipeId: null,
            },
    ),
  );
}

/** 칸마다 메뉴 이름(레시피가 아니면 종류)을 "날짜 끼니" 키로 돌려준다. */
export function menuOf(view: WeekPlanView): Record<string, string> {
  if (view.plan === null) throw new Error(`${view.weekStart} 주에 식단이 없다`);
  const menu: Record<string, string> = {};
  for (const day of view.plan.days) {
    for (const meal of day.meals) {
      menu[`${meal.date} ${meal.slot}`] =
        meal.kind === "recipe" ? meal.recipe.name : meal.kind;
    }
  }
  return menu;
}
