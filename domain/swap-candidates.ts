/**
 * 끼니 교체 후보 (규칙 8, B-12). 주간 식단과 칸 하나를 받아 그 칸에 넣을 수 있는 다른 레시피를 돌려준다.
 *
 * 후보가 지키는 것 (Q5):
 * - 같은 끼니 풀의 활성 레시피이고, 지금 들어 있는 레시피가 아니다. 점심 칸은 점심만·둘 다, 저녁 칸은 저녁만·둘 다 (B3-24 5번).
 * - 규칙 2: 전날과 다음 날의 점심·저녁에 같은 이름이 없다. 주의 끝에서는 앞 주 일요일, 뒤 주 월요일과 비교한다.
 * - 규칙 3: 같은 날 다른 끼니(점심↔저녁)와 주 단백질이 겹치지 않는다.
 * - 규칙 5: 그 날이 지금 어떤 상태인지에 따라 다르다.
 *   - 지금 기준 충족인 날: 넣은 뒤에도 기준 충족이어야 한다. 지금 간식으로 안 되면 간식을 바꿔서 되는 경우까지
 *     후보이고, 그때는 바뀔 간식이 후보에 함께 들어 있다.
 *   - 지금 기준 벗어남인 날 (Q5 변경): 넣은 뒤 기준 충족이 되거나, 벗어난 정도가 지금 이하면 후보다.
 *     지금보다 멀어지는 레시피는 후보가 아니다.
 *   - 외식·스킵 칸을 다시 채울 때: 견줄 "지금"이 없으므로 규칙 2·3을 지키는 레시피가 모두 나온다.
 *   - 넣은 뒤에도 판정 제외인 날(치팅·외식·스킵이 남는 날)에는 적용하지 않는다.
 * - 간식은 그 날을 기준 충족으로 만들 수 있을 때만 함께 바꾼다. 넣어도 기준 벗어남으로 남는 후보는 간식을 건드리지 않는다.
 * 규칙 4와 규칙 6(가벼운 저녁)은 후보를 거르는 데 쓰지 않는다.
 *
 * "벗어난 정도"는 생성이 가장 가까운 조합을 고를 때 쓰는 값과 같다 (day-verdict.ts의 distanceFromStandard).
 */
import { addDays } from "./date.ts";
import { distanceFromStandard, type NutritionTotals } from "./day-verdict.ts";
import type { MealRef, PlanItem, WeekBoundary, WeekPlan } from "./plan.ts";
import { type PoolRecipe, type Slot, servesSlot } from "./recipe.ts";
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
  /**
   * 넣은 뒤에도 그 날이 기준 벗어남인지 (B-12 13번). 넣으면 기준 충족이 되는 후보와 판정 제외로 남는 날의 후보는 false다.
   * true는 지금 기준 벗어남인 날의 칸과 외식·스킵 칸에서만 나온다.
   */
  staysMissed: boolean;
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

function distanceOf(
  recipes: readonly PoolRecipe[],
  standard: NutritionStandard,
): number {
  return distanceFromStandard(sumOf(recipes), standard);
}

/** 규칙 5를 따질 날의 "넣은 뒤 벗어난 정도"의 상한. 기준 충족인 날은 0이다. */
const NO_LIMIT = Number.POSITIVE_INFINITY;

/**
 * 넣은 뒤 벗어난 정도가 얼마까지면 후보인지 정한다.
 * - 그 칸이 지금 레시피면 그 날의 지금 벗어난 정도다. 기준 충족인 날은 0이라 기준을 맞추는 후보만 남는다.
 * - 그 칸이 외식·스킵이면 견줄 "지금"이 없어 상한이 없다.
 */
function limitOf(
  day: Day,
  target: MealRef,
  standard: NutritionStandard,
): number {
  if (day[target.slot]?.recipe == null) return NO_LIMIT;
  const recipes = [day.lunch, day.snack, day.dinner].map(
    (meal) => meal?.recipe ?? null,
  );
  if (recipes.some((recipe) => recipe === null)) return NO_LIMIT;
  return distanceOf(
    recipes.filter((recipe) => recipe !== null),
    standard,
  );
}

type Settled = Pick<SwapCandidate, "snackChange" | "staysMissed">;

/**
 * 점심과 저녁이 정해졌을 때 간식을 어떻게 할지 정한다.
 * 1. 지금 간식으로 기준이 맞으면 그대로 둔다.
 * 2. 안 맞으면 기준을 맞추는 다른 활성 간식 가운데 하루 칼로리가 기준 칼로리에 가장 가까운 것으로 바꾼다
 *    (같으면 풀에서 앞선 것).
 * 3. 어떤 간식으로도 기준을 맞출 수 없으면 간식은 그대로 두고, 벗어난 정도가 상한 이하일 때만 후보로 남긴다.
 * 후보가 될 수 없으면 null이다.
 */
function settleSnack(
  lunch: PoolRecipe,
  dinner: PoolRecipe,
  currentSnack: PoolRecipe,
  input: FindSwapCandidatesInput,
  limit: number,
): Settled | null {
  const { recipes, standard } = input;
  const distance = distanceOf([lunch, currentSnack, dinner], standard);
  if (distance === 0) return { snackChange: null, staysMissed: false };

  const offBy = (snack: PoolRecipe) =>
    Math.abs(sumOf([lunch, snack, dinner]).kcal - standard.dailyKcal);
  let closest: PoolRecipe | null = null;
  for (const snack of recipes) {
    if (!snack.isActive || snack.meal !== "snack") continue;
    if (distanceOf([lunch, snack, dinner], standard) !== 0) continue;
    if (closest === null || offBy(snack) < offBy(closest)) closest = snack;
  }
  if (closest !== null) {
    return {
      snackChange: { fromRecipeId: currentSnack.id, toRecipeId: closest.id },
      staysMissed: false,
    };
  }
  return distance <= limit ? { snackChange: null, staysMissed: true } : null;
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
  const { target, standard } = input;
  const otherMeal =
    (target.slot === "lunch" ? day.dinner : day.lunch)?.recipe ?? null;
  const snack = day.snack?.recipe ?? null;
  const neighborNames = listNeighborMenuNames(input, findRecipe);
  const limit = limitOf(day, target, standard);

  const candidates: SwapCandidate[] = [];
  for (const recipe of pool) {
    if (neighborNames.includes(recipe.name)) continue;
    if (clashesWith(recipe, otherMeal)) continue;
    if (otherMeal === null || snack === null) {
      // 넣은 뒤에도 판정 제외인 날이다. 규칙 5를 따지지 않는다.
      candidates.push({
        recipeId: recipe.id,
        snackChange: null,
        staysMissed: false,
      });
      continue;
    }
    const [lunch, dinner] =
      target.slot === "lunch" ? [recipe, otherMeal] : [otherMeal, recipe];
    const settled = settleSnack(lunch, dinner, snack, input, limit);
    if (settled === null) continue;
    candidates.push({ recipeId: recipe.id, ...settled });
  }
  return candidates;
}

/** 간식 칸의 후보. 간식에는 규칙 2와 3이 없고 규칙 5만 본다. */
function findSnackCandidates(
  input: FindSwapCandidatesInput,
  day: Day,
  pool: readonly PoolRecipe[],
): SwapCandidate[] {
  const { target, standard } = input;
  const lunch = day.lunch?.recipe ?? null;
  const dinner = day.dinner?.recipe ?? null;
  const limit = limitOf(day, target, standard);

  const candidates: SwapCandidate[] = [];
  for (const snack of pool) {
    const distance =
      lunch === null || dinner === null
        ? 0
        : distanceOf([lunch, snack, dinner], standard);
    if (distance > limit) continue;
    candidates.push({
      recipeId: snack.id,
      snackChange: null,
      staysMissed: distance > 0,
    });
  }
  return candidates;
}

/**
 * 그 칸에 넣을 수 있는 레시피를 돌려준다.
 * 순서는 넣으면 기준 충족이 되는 후보가 먼저, 넣어도 기준 벗어남인 후보가 그 뒤다. 각 묶음 안에서는 풀에 적힌 순서다.
 * 외식·스킵 칸을 가리키면 "그 칸을 다시 채울 때 넣을 수 있는 레시피"가 나온다 (표시를 해제할 때 쓴다. refill-meal.ts).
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
      servesSlot(recipe.meal, target.slot) &&
      recipe.id !== current.recipe?.id,
  );
  const candidates =
    target.slot === "snack"
      ? findSnackCandidates(input, day, pool)
      : findMainMealCandidates(input, day, pool, findRecipe);
  return {
    ok: true,
    candidates: [
      ...candidates.filter((candidate) => !candidate.staysMissed),
      ...candidates.filter((candidate) => candidate.staysMissed),
    ],
  };
}
