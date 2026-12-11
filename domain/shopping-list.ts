/**
 * 장보기 합산 (B-15). DB도 화면도 모르는 순수 함수다.
 *
 * 확정된 주간 식단 하나를 받아 재료별 필요량을 합치고 카테고리로 묶는다 (SPEC 5장-1·2·3, 규칙 7).
 * - 레시피 칸의 재료만 센다. 치팅·외식·스킵 칸은 재료가 없다.
 * - 상시 재고 품목은 수량 없이 "재고 확인"으로 나오고, 식단에 쓰이지 않아도 항상 나온다.
 *   상시 재고인지는 넘겨받은 재료의 isStaple로 판단한다. 설정에서 양파를 상시 재고로 바꾸면 양파도 "재고 확인"이다.
 * - 일반 품목은 필요량이 0이면(식단에 쓰이지 않으면) 나오지 않는다.
 * - 상시 재고에서 뺀 분량 없는 재료(사용자가 만든 것, v3 B3-29)는 그 주 식단에 쓰이면 "분량 없는 살 것" 줄(no_amount)로
 *   이름만 나온다 (Q-T3-4 B, B3-34). 쓰이지 않으면 나오지 않는다. 여러 레시피·여러 끼니에 있어도 한 줄이다.
 * - 분량 빈 줄(v3 묶음 바 B3-72, ★10: 단위가 있는 재료인데 레시피 줄의 분량이 빔. 재료 단위를 바꾸면 생긴다)은 합계에 넣지 않는다.
 *   분량이 있는 쓰임이 하나라도 있으면 그 합계로 보통 줄(quantity)이고, 쓰임이 모두 분량 빈 줄이면 이름만 있는 줄(no_amount)이다.
 *   둘 다 amountBlank: true가 붙는다. 빈 줄 몫을 어림해 더하지 않는다. 상시 재고 품목은 그대로 "재고 확인"이다.
 * - 구매 단위로 올리기, 쿠팡 링크, 합산 내역, "집에 있음" 체크는 여기서 하지 않는다 (B-16, B-17).
 */
import {
  INGREDIENT_CATEGORIES,
  type IngredientCategory,
  type IngredientUnit,
} from "./ingredient.ts";
import type { PlanStatus, WeekPlan } from "./plan.ts";

/** 합산에 쓰는 재료 값. DB의 ingredients에서 고른다. */
export type ShoppingIngredient = {
  id: number;
  name: string;
  category: IngredientCategory;
  /**
   * null이면 분량을 정하지 않는 품목이다. 기본 품목 5개는 늘 상시 재고이고(DB 제약), 사용자가 만든 것은 상시 재고에서 뺄 수 있다
   * (v3 B3-29). 뺀 것은 장보기에 분량 없는 살 것 줄(no_amount)로 나온다.
   */
  unit: IngredientUnit | null;
  isStaple: boolean;
};

/** 레시피 하나에 든 재료 하나와 그 분량. DB의 recipe_ingredients 한 줄이다. */
export type RecipeIngredientAmount = {
  recipeId: number;
  ingredientId: number;
  /** 재료의 단위로 센 분량. 분량을 정하지 않는 품목은 null이다. */
  amount: number | null;
};

/** 저장된 주간 식단과 그 상태. 그 주에 식단이 없으면 null을 넘긴다. */
export type ShoppingSource = {
  status: PlanStatus;
  plan: WeekPlan;
};

export type BuildShoppingListInput = {
  saved: ShoppingSource | null;
  /** 재료 전부. 이 순서가 카테고리 안 품목의 순서가 된다. */
  ingredients: readonly ShoppingIngredient[];
  /** 레시피별 재료. 식단에 든 레시피의 재료가 모두 있어야 한다 (비활성 레시피 포함). */
  recipeIngredients: readonly RecipeIngredientAmount[];
};

type ShoppingItemBase = {
  ingredientId: number;
  name: string;
  category: IngredientCategory;
};

/**
 * 장보기 품목 하나.
 * - quantity: 일반 품목. 필요량(neededAmount)은 식단의 분량 합계다. 구매 단위로 올리기 전 값이다.
 * - no_amount: 분량 없는 살 것 (v3 B3-34). 상시 재고에서 뺀 분량 없는 재료가 그 주 식단에 쓰인다. 이름만 있고 분량·단위가 없다.
 *   단위가 있는 재료의 쓰임이 모두 분량 빈 줄일 때도 이 종류다 (B3-72 2번, amountBlank: true).
 * - stock_check: 상시 재고 품목. 수량 없이 "재고 확인"으로 보인다.
 * - amountBlank: 분량 빈 줄이 섞인 품목 (B3-72, ★10). 있을 때만 true로 붙는다. quantity면 분량 있는 줄만 더한 합계다.
 */
export type ShoppingItem = ShoppingItemBase &
  (
    | {
        kind: "quantity";
        unit: IngredientUnit;
        neededAmount: number;
        amountBlank?: true;
      }
    | { kind: "no_amount"; amountBlank?: true }
    | { kind: "stock_check" }
  );

/**
 * 카테고리 하나의 품목. 일반 품목이 먼저, 그 뒤에 분량 빈 줄만 있는 품목(B3-72 2번), 분량 없는 살 것, 상시 재고 품목 순서다.
 * 각각은 재료 순서다. (사야 하는 품목이 먼저, 집에 있는지 볼 품목이 뒤다. 화면 명세(v3) 40.4, 58.7-6)
 */
export type ShoppingCategoryGroup = {
  category: IngredientCategory;
  items: readonly ShoppingItem[];
};

export type ShoppingList = {
  weekStart: string;
  /** 항상 3개이고 순서는 INGREDIENT_CATEGORIES(단백질, 탄수화물, 채소·양념)다. 품목이 없는 카테고리도 빈 배열로 들어 있다. */
  categories: readonly ShoppingCategoryGroup[];
};

export type BuildShoppingListResult =
  | { ok: true; list: ShoppingList }
  /** no_confirmed_plan: 그 주에 식단이 없거나 초안뿐이다. 장보기는 확정된 식단으로만 만든다. */
  | { ok: false; reason: "no_confirmed_plan" };

/** 분량은 DB에 소수 둘째 자리까지 저장된다. 더하며 생기는 0.30000000000000004 같은 오차를 그 자리에서 정리한다. */
function roundAmount(value: number): number {
  return Math.round(value * 100) / 100;
}

/** 재료 하나의 합계. knownCount는 분량이 있는 쓰임 수다. */
type AmountSum = {
  total: number;
  knownCount: number;
  hasUnknownAmount: boolean;
};

/** 식단의 레시피 칸마다 재료 분량을 더한다. 재료 id → 합계. */
function sumAmounts(
  plan: WeekPlan,
  recipeIngredients: readonly RecipeIngredientAmount[],
): Map<number, AmountSum> {
  const byRecipe = new Map<number, RecipeIngredientAmount[]>();
  for (const row of recipeIngredients) {
    const rows = byRecipe.get(row.recipeId) ?? [];
    rows.push(row);
    byRecipe.set(row.recipeId, rows);
  }

  const sums = new Map<number, AmountSum>();
  for (const item of plan.items) {
    // 남은 끼니 칸(B3-26)은 처음 끼니의 두 끼 몫 재료로 이미 샀다
    if (item.kind !== "recipe" || item.leftoverOf) continue;
    for (const row of byRecipe.get(item.recipeId) ?? []) {
      const sum = sums.get(row.ingredientId) ?? {
        total: 0,
        knownCount: 0,
        hasUnknownAmount: false,
      };
      if (row.amount === null) sum.hasUnknownAmount = true;
      else {
        sum.total += row.amount;
        sum.knownCount += 1;
      }
      sums.set(row.ingredientId, sum);
    }
  }
  return sums;
}

function toItem(
  ingredient: ShoppingIngredient,
  sum: AmountSum | undefined,
): ShoppingItem | null {
  const base: ShoppingItemBase = {
    ingredientId: ingredient.id,
    name: ingredient.name,
    category: ingredient.category,
  };
  if (ingredient.isStaple) return { ...base, kind: "stock_check" };
  if (sum === undefined) return null;
  // 상시 재고에서 뺀 분량 없는 재료 (B3-34): 레시피 줄에 분량이 없으니 합칠 수가 없다. 이름만 한 줄이다
  if (ingredient.unit === null) return { ...base, kind: "no_amount" };
  // 분량 빈 줄 (B3-72, ★10): 분량 있는 줄만 더한다. 모두 비면 이름만 있는 줄이다 (빈 줄 몫을 지어내지 않는다)
  if (sum.hasUnknownAmount) {
    if (sum.knownCount === 0) {
      return { ...base, kind: "no_amount", amountBlank: true };
    }
    return {
      ...base,
      kind: "quantity",
      unit: ingredient.unit,
      neededAmount: roundAmount(sum.total),
      amountBlank: true,
    };
  }
  return {
    ...base,
    kind: "quantity",
    unit: ingredient.unit,
    neededAmount: roundAmount(sum.total),
  };
}

/**
 * 확정된 주간 식단의 장보기 목록을 만든다.
 * 식단이 없거나 초안이면 목록 대신 no_confirmed_plan을 돌려준다 (B-15 9번).
 * 식단의 재료가 ingredients에 없으면 넘긴 쪽의 실수이므로 오류를 던진다.
 */
export function buildShoppingList(
  input: BuildShoppingListInput,
): BuildShoppingListResult {
  const { saved, ingredients, recipeIngredients } = input;
  if (saved === null || saved.status !== "confirmed") {
    return { ok: false, reason: "no_confirmed_plan" };
  }

  const sums = sumAmounts(saved.plan, recipeIngredients);
  const known = new Set(ingredients.map((ingredient) => ingredient.id));
  for (const ingredientId of sums.keys()) {
    if (!known.has(ingredientId)) {
      throw new Error(`재료 목록에 없는 재료다: id ${ingredientId}`);
    }
  }

  const items = ingredients
    .map((ingredient) => toItem(ingredient, sums.get(ingredient.id)))
    .filter((item) => item !== null);

  return {
    ok: true,
    list: {
      weekStart: saved.plan.weekStart,
      categories: INGREDIENT_CATEGORIES.map((category) => {
        const inCategory = items.filter((item) => item.category === category);
        return {
          category,
          items: [
            ...inCategory.filter((item) => item.kind === "quantity"),
            ...inCategory.filter(
              (item) => item.kind === "no_amount" && item.amountBlank === true,
            ),
            ...inCategory.filter(
              (item) => item.kind === "no_amount" && item.amountBlank !== true,
            ),
            ...inCategory.filter((item) => item.kind === "stock_check"),
          ],
        };
      }),
    },
  };
}
