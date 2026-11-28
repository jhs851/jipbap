/**
 * 끼니 교체 후보 (규칙 8, B-12). 주간 식단과 칸 하나를 받아 그 칸에 넣을 수 있는 다른 레시피를 돌려준다.
 *
 * 후보가 지키는 것 (Q5):
 * - 같은 끼니 풀의 활성 레시피이고, 지금 들어 있는 레시피가 아니다.
 * - 규칙 2: 전날과 다음 날의 점심·저녁에 같은 이름이 없다. 주의 끝에서는 앞 주 일요일, 뒤 주 월요일과 비교한다.
 * - 규칙 3: 같은 날 다른 끼니(점심↔저녁)와 주 단백질이 겹치지 않는다.
 * - 규칙 5: 넣은 뒤 그 날이 기준 충족이다. 지금 간식으로 안 되면 간식을 바꿔서 되는 경우까지 후보이고,
 *   그때는 바뀔 간식이 후보에 함께 들어 있다. 넣은 뒤에도 판정 제외인 날(치팅·외식·스킵이 남는 날)에는 적용하지 않는다.
 * 규칙 4와 규칙 6(가벼운 저녁)은 후보를 거르는 데 쓰지 않는다.
 */
import { addDays } from "./date.ts";
import { findNutritionGaps, type NutritionTotals } from "./day-verdict.ts";
import type { MealRef, PlanItem, WeekBoundary, WeekPlan } from "./plan.ts";
import type { PoolRecipe, Slot } from "./recipe.ts";
import { createRecipeLookup, type RecipeLookup } from "./recipe-lookup.ts";
import type { NutritionStandard } from "./settings.ts";

export type FindSwapCandidatesInput = {
  plan: WeekPlan;
  /** 바꿀 칸. */
  target: MealRef;
  /** 레시피 풀. 식단에 든 레시피(비활성 포함)가 모두 들어 있어야 한다. */
  recipes: readonly PoolRecipe[];
  /** 지금 설정의 하루 기준. */
  standard: NutritionStandard;
  boundary: WeekBoundary;
};

/** 후보를 넣을 때 간식이 함께 바뀌는 경우, 무엇에서 무엇으로 바뀌는지. */
export type SnackChange = {
  fromRecipeId: number;
  toRecipeId: number;
};

export type SwapCandidate = {
  recipeId: number;
  /** 이 후보를 넣으면 간식도 함께 바꿔야 기준이 맞는 경우에만 들어 있다. 아니면 null. */
  snackChange: SnackChange | null;
};

export type SwapCandidatesResult =
  /** candidates는 풀에 적힌 순서다. 조건을 지키는 레시피가 없으면 빈 배열이다. */
  | { ok: true; candidates: readonly SwapCandidate[] }
  /** cheat_cell: 치팅 칸은 교체할 수 없다. */
  | { ok: false; reason: "cheat_cell" };

type Meal = {
  item: PlanItem;
  /** 레시피 칸이 아니면 null. */
  recipe: PoolRecipe | null;
};

type Day = Record<Slot, Meal | null>;

function readDay(plan: WeekPlan, date: string, findRecipe: RecipeLookup): Day {
  const day: Day = { lunch: null, snack: null, dinner: null };
  for (const item of plan.items) {
    if (item.date !== date) continue;
    day[item.slot] = {
      item,
      recipe: item.kind === "recipe" ? findRecipe(item.recipeId) : null,
    };
  }
  return day;
}

function menuNamesOf(day: Day): string[] {
  return [day.lunch, day.dinner]
    .map((meal) => meal?.recipe ?? null)
    .filter((recipe) => recipe !== null)
    .map((recipe) => recipe.name);
}

/** 전날과 다음 날의 점심·저녁 메뉴 이름. 주의 끝에서는 앞뒤 주의 이름을 쓴다. */
function listNeighborMenuNames(
  input: FindSwapCandidatesInput,
  findRecipe: RecipeLookup,
): string[] {
  const { plan, target, boundary } = input;
  const firstDate = plan.weekStart;
  const lastDate = addDays(plan.weekStart, 6);
  const before =
    target.date === firstDate
      ? boundary.previousSundayMenuNames
      : menuNamesOf(readDay(plan, addDays(target.date, -1), findRecipe));
  const after =
    target.date === lastDate
      ? boundary.nextMondayMenuNames
      : menuNamesOf(readDay(plan, addDays(target.date, 1), findRecipe));
  return [...before, ...after];
}

function sumOf(recipes: readonly PoolRecipe[]): NutritionTotals {
  return {
    kcal: recipes.reduce((sum, recipe) => sum + recipe.kcal, 0),
    proteinG: recipes.reduce((sum, recipe) => sum + recipe.proteinG, 0),
  };
}

function meetsStandard(
  recipes: readonly PoolRecipe[],
  standard: NutritionStandard,
): boolean {
  return findNutritionGaps(sumOf(recipes), standard).length === 0;
}

/**
 * 점심과 저녁이 정해졌을 때 간식을 어떻게 할지 정한다.
 * 지금 간식으로 기준이 맞으면 그대로 둔다. 안 맞으면 기준을 맞추는 다른 활성 간식 가운데
 * 하루 칼로리가 기준 칼로리에 가장 가까운 것을 고른다 (같으면 풀에서 앞선 것).
 * 어떤 간식으로도 안 되면 "unreachable"이다.
 */
function adjustSnack(
  lunch: PoolRecipe,
  dinner: PoolRecipe,
  currentSnack: PoolRecipe,
  input: FindSwapCandidatesInput,
): SnackChange | null | "unreachable" {
  const { recipes, standard } = input;
  if (meetsStandard([lunch, currentSnack, dinner], standard)) return null;

  const offBy = (snack: PoolRecipe) =>
    Math.abs(sumOf([lunch, snack, dinner]).kcal - standard.dailyKcal);
  let closest: PoolRecipe | null = null;
  for (const snack of recipes) {
    if (!snack.isActive || snack.slot !== "snack") continue;
    if (!meetsStandard([lunch, snack, dinner], standard)) continue;
    if (closest === null || offBy(snack) < offBy(closest)) closest = snack;
  }
  if (closest === null) return "unreachable";
  return { fromRecipeId: currentSnack.id, toRecipeId: closest.id };
}

/** 규칙 3: 같은 날 다른 끼니와 주 단백질이 겹치는가. */
function clashesWith(
  recipe: PoolRecipe,
  otherMeal: PoolRecipe | null,
): boolean {
  return (
    otherMeal !== null &&
    recipe.mainProtein !== null &&
    recipe.mainProtein === otherMeal.mainProtein
  );
}

/** 점심 또는 저녁 칸의 후보. */
function findMainMealCandidates(
  input: FindSwapCandidatesInput,
  day: Day,
  pool: readonly PoolRecipe[],
  findRecipe: RecipeLookup,
): SwapCandidate[] {
  const { target } = input;
  const otherMeal =
    (target.slot === "lunch" ? day.dinner : day.lunch)?.recipe ?? null;
  const snack = day.snack?.recipe ?? null;
  const neighborNames = listNeighborMenuNames(input, findRecipe);

  const candidates: SwapCandidate[] = [];
  for (const recipe of pool) {
    if (neighborNames.includes(recipe.name)) continue;
    if (clashesWith(recipe, otherMeal)) continue;
    if (otherMeal === null || snack === null) {
      // 넣은 뒤에도 판정 제외인 날이다. 규칙 5를 따지지 않는다.
      candidates.push({ recipeId: recipe.id, snackChange: null });
      continue;
    }
    const [lunch, dinner] =
      target.slot === "lunch" ? [recipe, otherMeal] : [otherMeal, recipe];
    const snackChange = adjustSnack(lunch, dinner, snack, input);
    if (snackChange === "unreachable") continue;
    candidates.push({ recipeId: recipe.id, snackChange });
  }
  return candidates;
}

/** 간식 칸의 후보. 간식에는 규칙 2와 3이 없고 규칙 5만 본다. */
function findSnackCandidates(
  input: FindSwapCandidatesInput,
  day: Day,
  pool: readonly PoolRecipe[],
): SwapCandidate[] {
  const lunch = day.lunch?.recipe ?? null;
  const dinner = day.dinner?.recipe ?? null;
  return pool
    .filter(
      (snack) =>
        lunch === null ||
        dinner === null ||
        meetsStandard([lunch, snack, dinner], input.standard),
    )
    .map((snack) => ({ recipeId: snack.id, snackChange: null }));
}

/**
 * 그 칸에 넣을 수 있는 레시피를 돌려준다.
 * 외식·스킵 칸을 가리키면 "그 칸을 다시 채울 때 넣을 수 있는 레시피"가 나온다 (표시를 해제할 때 쓴다).
 * 식단에 없는 칸을 가리키면 넘긴 쪽의 실수이므로 오류를 던진다.
 */
export function findSwapCandidates(
  input: FindSwapCandidatesInput,
): SwapCandidatesResult {
  const { plan, target, recipes } = input;
  const findRecipe = createRecipeLookup(recipes);
  const day = readDay(plan, target.date, findRecipe);
  const current = day[target.slot];
  if (current === null) {
    throw new Error(`식단에 없는 칸이다: ${target.date} ${target.slot}`);
  }
  if (current.item.kind === "cheat") return { ok: false, reason: "cheat_cell" };

  const pool = recipes.filter(
    (recipe) =>
      recipe.isActive &&
      recipe.slot === target.slot &&
      recipe.id !== current.recipe?.id,
  );
  const candidates =
    target.slot === "snack"
      ? findSnackCandidates(input, day, pool)
      : findMainMealCandidates(input, day, pool, findRecipe);
  return { ok: true, candidates };
}
