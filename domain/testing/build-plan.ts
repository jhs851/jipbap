/**
 * 테스트에서 주간 식단을 메뉴 이름으로 적어 만든다. 레시피는 시드 풀에서 찾는다.
 */
import { weekDates } from "../date.ts";
import { DAY_SLOTS, type PlanItem, type WeekPlan } from "../plan.ts";
import type { Slot } from "../recipe.ts";
import { WEEKDAYS, type Weekday } from "../settings.ts";
import { seedRecipe } from "./seed-pool.ts";

/** 칸 하나: 메뉴 이름, 또는 레시피가 아닌 칸의 종류. */
export type MealSpec = string;

/** 하루: [점심, 간식, 저녁]. */
export type DaySpec = readonly [MealSpec, MealSpec, MealSpec];

function toItem(date: string, slot: Slot, spec: MealSpec): PlanItem {
  if (spec === "cheat" || spec === "eat_out" || spec === "skip") {
    return { date, slot, kind: spec, recipeId: null };
  }
  return { date, slot, kind: "recipe", recipeId: seedRecipe(slot, spec).id };
}

/** 요일별로 [점심, 간식, 저녁]을 적어 21칸 식단을 만든다. */
export function buildPlan(
  weekStart: string,
  days: Record<Weekday, DaySpec>,
): WeekPlan {
  const dates = weekDates(weekStart);
  return {
    weekStart,
    items: WEEKDAYS.flatMap((weekday, index) =>
      DAY_SLOTS.map((slot, slotIndex) =>
        toItem(dates[index], slot, days[weekday][slotIndex]),
      ),
    ),
  };
}
