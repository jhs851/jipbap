/**
 * 하루에 놓을 수 있는 (점심, 저녁) 조합을 만든다. 식단 생성의 첫 단계다.
 *
 * - 규칙 1: 점심은 점심 풀, 저녁은 저녁 풀, 간식은 간식 풀의 활성 레시피에서만 고른다.
 *   점심·저녁 둘 다인 레시피(B3-23)는 점심 풀과 저녁 풀 모두에 든다.
 * - 규칙 3: 점심과 저녁의 주 단백질이 같은 조합은 만들지 않는다.
 *   그래서 둘 다인 레시피가 같은 날 점심과 저녁에 함께 오지 않는다 (같은 레시피는 주 단백질이 같다, B3-24 2번).
 * - 규칙 5: 조합마다 "간식을 가장 잘 골랐을 때 기준에서 얼마나 벗어나는지"를 계산해 둔다.
 *   간식은 그 날의 합계에만 영향을 주므로 점심과 저녁이 정해지면 따로 고를 수 있다.
 */
import { distanceFromStandard, type NutritionTotals } from "./day-verdict.ts";
import type { PlanItem } from "./plan.ts";
import { type PoolRecipe, type Slot, servesSlot } from "./recipe.ts";
import type { NutritionStandard } from "./settings.ts";
import type { DayLayout } from "./week-layout.ts";

/**
 * 규칙 5를 얼마나 못 지켰는지. 작을수록 좋다.
 * 기준을 맞추지 못한 날의 수를 먼저 비교하고, 같으면 벗어난 정도의 합을 비교한다.
 */
export type Rule5Cost = {
  missedDays: number;
  distance: number;
};

/** 하루에 놓을 수 있는 조합 하나. 채우지 않는 칸(치팅·외식·스킵)은 null이다. */
export type DayOption = {
  lunch: PoolRecipe | null;
  dinner: PoolRecipe | null;
  /** 이 조합에 넣을 수 있는 간식. 이 가운데 하나를 무작위로 고른다. 간식 칸을 채우지 않으면 비어 있다. */
  snacks: readonly PoolRecipe[];
  cost: Rule5Cost;
};

const NO_COST: Rule5Cost = { missedDays: 0, distance: 0 };

function sumOf(recipes: readonly PoolRecipe[]): NutritionTotals {
  return {
    kcal: recipes.reduce((sum, recipe) => sum + recipe.kcal, 0),
    proteinG: recipes.reduce((sum, recipe) => sum + recipe.proteinG, 0),
  };
}

/**
 * 점심과 저녁이 정해진 날에 기준에 가장 가까운 간식들을 고른다 (규칙 5의 간식 조정).
 * 기준을 맞추는 간식이 있으면 그 간식들이 전부 나오고 distance는 0이다.
 * 없으면 가장 덜 벗어나는 간식이 나온다 (Q4).
 */
export function findClosestSnacks(
  lunch: PoolRecipe,
  dinner: PoolRecipe,
  snacks: readonly PoolRecipe[],
  standard: NutritionStandard,
): { snacks: PoolRecipe[]; distance: number } {
  let closest: PoolRecipe[] = [];
  let distance = Number.POSITIVE_INFINITY;
  for (const snack of snacks) {
    const candidate = distanceFromStandard(
      sumOf([lunch, snack, dinner]),
      standard,
    );
    if (candidate < distance) {
      closest = [snack];
      distance = candidate;
    } else if (candidate === distance) {
      closest.push(snack);
    }
  }
  return { snacks: closest, distance };
}

function hasSameMainProtein(lunch: PoolRecipe, dinner: PoolRecipe): boolean {
  return lunch.mainProtein !== null && lunch.mainProtein === dinner.mainProtein;
}

/** 그 끼니 칸에 넣을 수 있는 활성 레시피 (규칙 1, B3-24: 점심 칸에는 점심만·둘 다, 저녁 칸에는 저녁만·둘 다). */
function activeOf(recipes: readonly PoolRecipe[], slot: Slot): PoolRecipe[] {
  return recipes.filter(
    (recipe) => recipe.isActive && servesSlot(recipe.meal, slot),
  );
}

/**
 * 하루의 조합을 전부 만든다. 놓을 수 있는 조합이 없으면 빈 배열이다
 * (예: 채워야 하는 칸의 풀에 활성 레시피가 없을 때).
 */
export function buildDayOptions(
  layout: DayLayout,
  recipes: readonly PoolRecipe[],
  standard: NutritionStandard,
): DayOption[] {
  const lunches =
    layout.kinds.lunch === "recipe" ? activeOf(recipes, "lunch") : [null];
  const dinners =
    layout.kinds.dinner === "recipe" ? activeOf(recipes, "dinner") : [null];
  const fillsSnack = layout.kinds.snack === "recipe";
  const snacks = fillsSnack ? activeOf(recipes, "snack") : [];
  if (fillsSnack && snacks.length === 0) return [];

  const options: DayOption[] = [];
  for (const lunch of lunches) {
    for (const dinner of dinners) {
      // 점심이나 저녁이 비는 날은 규칙 3을 따질 것이 없고, 판정 대상 날도 아니다.
      if (lunch === null || dinner === null) {
        options.push({ lunch, dinner, snacks, cost: NO_COST });
        continue;
      }
      if (hasSameMainProtein(lunch, dinner)) continue;
      // 간식 칸이 비는 날도 판정 대상 날이 아니다 (Q4).
      if (!fillsSnack) {
        options.push({ lunch, dinner, snacks, cost: NO_COST });
        continue;
      }
      const closest = findClosestSnacks(lunch, dinner, snacks, standard);
      options.push({
        lunch,
        dinner,
        snacks: closest.snacks,
        cost: {
          missedDays: closest.distance === 0 ? 0 : 1,
          distance: closest.distance,
        },
      });
    }
  }
  return options;
}

/**
 * 그대로 둘 날(v2 Q61 A)의 조합 하나. 저장된 칸 그대로이고 규칙 1·3은 따지지 않는다 (이미 먹은 사실이다).
 * 비활성 레시피여도 그대로 둔다. 비용(규칙 5)은 다른 날과 같은 방법으로 센다: 점심·저녁·간식이 다 레시피일 때만 판정 대상 날이다.
 * 풀에 없는 레시피 id면 넘긴 쪽의 실수이므로 오류를 던진다.
 */
export function buildKeptDayOption(
  items: readonly PlanItem[],
  recipes: readonly PoolRecipe[],
  standard: NutritionStandard,
): DayOption {
  const recipeOf = (slot: Slot): PoolRecipe | null => {
    const item = items.find((candidate) => candidate.slot === slot);
    if (item === undefined || item.kind !== "recipe") return null;
    const recipe = recipes.find((candidate) => candidate.id === item.recipeId);
    if (recipe === undefined) {
      throw new Error(`그대로 둘 칸의 레시피가 풀에 없다: ${item.recipeId}`);
    }
    return recipe;
  };
  const lunch = recipeOf("lunch");
  const dinner = recipeOf("dinner");
  const snack = recipeOf("snack");
  const snacks = snack === null ? [] : [snack];
  if (lunch === null || dinner === null || snack === null) {
    return { lunch, dinner, snacks, cost: NO_COST };
  }
  const { distance } = findClosestSnacks(lunch, dinner, snacks, standard);
  return {
    lunch,
    dinner,
    snacks,
    cost: { missedDays: distance === 0 ? 0 : 1, distance },
  };
}
