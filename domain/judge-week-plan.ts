/** 주간 식단의 7일을 하루씩 판정한다. */
import { type DayVerdict, type JudgedMeal, judgeDay } from "./day-verdict.ts";
import type { PlanItem, WeekPlan } from "./plan.ts";
import type { PoolRecipe } from "./recipe.ts";
import { createRecipeLookup, type RecipeLookup } from "./recipe-lookup.ts";
import type { NutritionStandard } from "./settings.ts";

/** 하루의 판정 결과. */
export type JudgedDay = {
  date: string;
  verdict: DayVerdict;
};

function toJudgedMeal(item: PlanItem, findRecipe: RecipeLookup): JudgedMeal {
  if (item.kind !== "recipe") return { kind: item.kind, recipe: null };
  const recipe = findRecipe(item.recipeId);
  return {
    kind: "recipe",
    recipe: { kcal: recipe.kcal, proteinG: recipe.proteinG },
  };
}

/**
 * 식단에 든 날짜마다 판정 결과를 돌려준다 (날짜순).
 * recipes에는 식단에 든 레시피가 모두 있어야 한다 (비활성 레시피 포함).
 */
export function judgeWeekPlan(
  plan: WeekPlan,
  recipes: readonly PoolRecipe[],
  standard: NutritionStandard,
): JudgedDay[] {
  const findRecipe = createRecipeLookup(recipes);
  const mealsByDate = new Map<string, JudgedMeal[]>();
  for (const item of plan.items) {
    const meals = mealsByDate.get(item.date) ?? [];
    meals.push(toJudgedMeal(item, findRecipe));
    mealsByDate.set(item.date, meals);
  }
  return [...mealsByDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, meals]) => ({ date, verdict: judgeDay(meals, standard) }));
}
