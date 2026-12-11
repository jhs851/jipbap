/**
 * 장보기 합산 내역 (B-16 7·9번, SPEC 5장-7): 재료마다 어느 날 어느 끼니의 어느 메뉴에 얼마나 쓰이는지.
 * DB도 화면도 모르는 순수 함수다.
 */
import { weekdayOf } from "./date.ts";
import { DAY_SLOTS, type PlanItem, type WeekPlan } from "./plan.ts";
import type { Slot } from "./recipe.ts";
import type { Weekday } from "./settings.ts";
import type { RecipeIngredientAmount } from "./shopping-list.ts";

/** 합산 내역 한 줄 = 한 끼. 화면에는 "월 점심 · 제육볶음 + 밥 · 180 g"으로 보인다. */
export type ShoppingUsage = {
  date: string;
  weekday: Weekday;
  slot: Slot;
  recipeName: string;
  /** 재료의 단위로 센 분량. 분량을 정하지 않는 품목(김치 등)은 null이다. */
  amount: number | null;
  /**
   * 그 끼니의 레시피가 두 끼 레시피인가 (v3 B3-25, design-v3 38.7 "두 끼" 표시). 늘 온다.
   * 남은 끼니 칸은 줄이 없으므로 true인 줄은 늘 처음 끼니이고, amount는 두 끼 몫이다.
   * 서버(shoppingBreakdown)는 늘 넣는다. 선택 칸인 것은 이 칸 전에 만든 앱 테스트 값이 그대로 타입 검사를 지나게 하려는 것이고, 없으면 false로 본다.
   */
  twoMeals?: boolean;
  /**
   * 분량 빈 줄인가 (v3 묶음 바 B3-72, 58.7-6 `… · 분량 빔`): 단위가 있는 재료인데 그 레시피 줄의 분량이 비어 있다. amount는 null이다.
   * 장보기 화면(domain/shopping-list-view.ts)이 분량 빈 줄이 섞인 품목에만 true로 단다. 없으면 분량 빈 줄이 아니다.
   */
  amountBlank?: boolean;
};

/** 레시피 id와 이름, 두 끼 여부. 식단에 든 레시피가 모두 있어야 한다 (비활성 레시피 포함). */
export type ShoppingRecipeName = {
  id: number;
  name: string;
  /** 두 끼 레시피인가 (B3-25). 없으면 false로 본다. */
  twoMeals?: boolean;
};

function slotOrder(item: PlanItem): number {
  return DAY_SLOTS.indexOf(item.slot as (typeof DAY_SLOTS)[number]);
}

/** 날짜순, 같은 날은 점심·간식·저녁 순서. 넘겨받은 칸의 순서에 기대지 않는다. */
function inMealOrder(items: readonly PlanItem[]): PlanItem[] {
  return [...items].sort(
    (a, b) => a.date.localeCompare(b.date) || slotOrder(a) - slotOrder(b),
  );
}

/**
 * 식단의 레시피 칸마다 재료 줄을 모은다. 재료 id → 내역.
 * 순서는 식단의 칸 순서(날짜순, 같은 날은 점심·간식·저녁)다. 치팅·외식·스킵 칸은 줄이 없다.
 */
export function shoppingBreakdown(
  plan: WeekPlan,
  recipes: readonly ShoppingRecipeName[],
  recipeIngredients: readonly RecipeIngredientAmount[],
): Map<number, ShoppingUsage[]> {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const byRecipe = new Map<number, RecipeIngredientAmount[]>();
  for (const row of recipeIngredients) {
    const rows = byRecipe.get(row.recipeId) ?? [];
    rows.push(row);
    byRecipe.set(row.recipeId, rows);
  }

  const usages = new Map<number, ShoppingUsage[]>();
  for (const item of inMealOrder(plan.items)) {
    // 남은 끼니 칸(B3-26)은 재료를 더하지 않는다
    if (item.kind !== "recipe" || item.leftoverOf) continue;
    const recipe = byId.get(item.recipeId);
    if (recipe === undefined) {
      throw new Error(`레시피 목록에 없는 레시피다: id ${item.recipeId}`);
    }
    for (const row of byRecipe.get(item.recipeId) ?? []) {
      const lines = usages.get(row.ingredientId) ?? [];
      lines.push({
        date: item.date,
        weekday: weekdayOf(item.date),
        slot: item.slot,
        recipeName: recipe.name,
        amount: row.amount,
        twoMeals: recipe.twoMeals === true,
      });
      usages.set(row.ingredientId, lines);
    }
  }
  return usages;
}
