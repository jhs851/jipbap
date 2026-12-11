/**
 * 장보기 화면이 한 주의 목록을 그리는 데 필요한 값 (B-16, B-17 7번, R1).
 * data/shopping-list.ts의 getShoppingListViewForApp이 DB에서 재료를 모아 buildShoppingListView로 만든다.
 *
 * buildShoppingList(B-15)의 합산 결과에 품목마다 구매량(B-16 1~5번), 쿠팡 링크(6번), 합산 내역(7·9번),
 * 저장된 "집에 있음" 체크(B-17)를 붙이고, 그 주가 과거 주인지를 함께 준다 (L4).
 * 화면은 이 값을 그리기만 한다. 구매량, 링크, 과거 주 여부를 화면에서 다시 계산하지 않는다.
 */
import { coupangSearchUrl } from "./coupang-link.ts";
import {
  fillQuantityOf,
  type SavedCoupangProduct,
  type ShoppingCoupangProduct,
} from "./coupang-product.ts";
import { coupangQueryWithWeight } from "./coupang-weight.ts";
import type { IngredientCategory, IngredientUnit } from "./ingredient.ts";
import { type Purchase, purchaseOf } from "./purchase.ts";
import {
  type ShoppingRecipeName,
  type ShoppingUsage,
  shoppingBreakdown,
} from "./shopping-breakdown.ts";
import {
  buildShoppingList,
  type RecipeIngredientAmount,
  type ShoppingIngredient,
  type ShoppingItem,
  type ShoppingSource,
} from "./shopping-list.ts";
import {
  type WeekPeriod,
  weekPeriodOf,
  weeksFromToday,
} from "./week-period.ts";

/** 장보기 화면용 재료 값. 합산에 쓰는 값에 쿠팡 검색어, 구매 묶음 크기, 저장한 쿠팡 상품을 더했다. DB의 ingredients에서 고른다. */
export type ShoppingViewIngredient = ShoppingIngredient & {
  coupangQuery: string;
  /** 살 수 있는 묶음 크기 목록. 계란 [10, 15], 두부 [1], 현미밥 [1]. 묶음이 없으면 null이다. */
  packSize: readonly number[] | null;
  /** 저장해 둔 쿠팡 상품 (B2-23). 저장하지 않은 재료는 null이다. */
  coupangProduct: SavedCoupangProduct | null;
};

type ShoppingItemViewBase = {
  ingredientId: number;
  name: string;
  category: IngredientCategory;
  /** 쿠팡 검색 링크. 모든 품목에 있다. 상품을 저장한 품목에도 그대로 있다 (B2-23 1번). */
  coupangUrl: string;
  /**
   * 저장해 둔 쿠팡 상품과 확장이 채울 수량 (B2-23, B2-34). 저장하지 않은 품목은 null이다.
   * 채울 수량은 "집에 있음" 체크와 관계없다 (B2-34 5번). 상시 재고 품목은 fillQuantity가 null이다 (4번).
   */
  coupangProduct: ShoppingCoupangProduct | null;
  /** 합산 내역. 날짜순, 같은 날은 점심·간식·저녁 순서. 식단에 쓰이지 않은 상시 재고 품목은 빈 배열이다. */
  usages: readonly ShoppingUsage[];
  /** 저장된 "집에 있음" 체크. 체크한 적이 없으면 false다. */
  haveAtHome: boolean;
};

/**
 * 장보기 품목 하나.
 * - quantity: 일반 품목. 필요량(neededAmount)과 구매량(purchase)이 둘 다 있다 (B-16 5번).
 * - no_amount: 분량 없는 살 것 (v3 B3-34, Q-T3-4 B). 상시 재고에서 뺀 분량 없는 재료가 그 주 식단에 쓰인다.
 *   분량·구매량이 없고 unit은 늘 null이다. 저장한 쿠팡 상품이 있으면 채울 수량은 1이다.
 * - stock_check: 상시 재고 품목. 수량 없이 "재고 확인"으로 보인다. unit은 합산 내역의 분량에 붙일 단위다
 *   (단백질 파우더는 "스쿱", 김치처럼 분량을 정하지 않는 품목은 null).
 */
export type ShoppingItemView = ShoppingItemViewBase &
  (
    | {
        kind: "quantity";
        unit: IngredientUnit;
        neededAmount: number;
        purchase: Purchase;
        /**
         * 분량 빈 레시피 이름 (v3 묶음 바 B3-72 1번, ★10, 화면 명세(v3) 58.7-6 "일부만 빔"). 그 주 쓰임 중 분량 빈 줄의 레시피이고,
         * 식단 순서(날짜, 점심·간식·저녁)로 같은 이름은 한 번이다. 이때 neededAmount·purchase는 분량 있는 줄만 더한 값이다.
         * 분량 빈 줄이 있을 때만 온다(비어 있지 않은 목록). 없으면 칸이 없다.
         */
        blankAmountRecipeNames?: readonly string[];
      }
    | {
        kind: "no_amount";
        unit: null;
        /**
         * 분량 빈 레시피 이름 (B3-72 2번, 58.7-6 "모두 빔"): 단위가 있는 재료인데 그 주 쓰임이 모두 분량 빈 줄이라 이름만 있는 줄이다.
         * 있을 때만 온다. 없으면 상시 재고에서 뺀 분량 없는 재료(B3-34)의 줄이다.
         */
        blankAmountRecipeNames?: readonly string[];
      }
    | { kind: "stock_check"; unit: IngredientUnit | null }
  );

export type ShoppingCategoryView = {
  category: IngredientCategory;
  /** 일반 품목이 먼저, 그 뒤에 분량 없는 살 것, 그 뒤에 상시 재고 품목. 각각은 재료 순서다. 체크한 품목도 제자리에 들어 있다. */
  items: readonly ShoppingItemView[];
};

export type ShoppingListView = {
  /** 그 주의 월요일. */
  weekStart: string;
  /** 서버가 구한 오늘 (한국 날짜). */
  today: string;
  /** 과거 주 / 이번 주 / 미래 주. 과거 주는 보기 전용이라 "집에 있음" 체크를 바꿀 수 없다 (L4). */
  period: WeekPeriod;
  /** 이번 주 0, 다음 주 1, 지난주 -1 (주 라벨). */
  weeksFromToday: number;
  /**
   * 장보기 목록. 그 주에 확정된 식단이 없으면(식단이 없거나 초안뿐) null이다. 오류가 아니다 (design.md 3.6).
   * categories는 항상 3개이고 순서는 단백질, 탄수화물, 채소·양념이다. 품목이 없는 묶음도 빈 items로 들어 있다.
   */
  list: { categories: readonly ShoppingCategoryView[] } | null;
};

export type BuildShoppingListViewInput = {
  weekStart: string;
  today: string;
  saved: ShoppingSource | null;
  /** 재료 전부. 이 순서가 묶음 안 품목의 순서가 된다. */
  ingredients: readonly ShoppingViewIngredient[];
  recipeIngredients: readonly RecipeIngredientAmount[];
  /** 레시피 이름. 식단에 든 레시피가 모두 있어야 한다 (비활성 레시피 포함). */
  recipes: readonly ShoppingRecipeName[];
  /** 그 주에 "집에 있음"으로 체크된 재료의 id. 목록에 없는 재료의 id가 섞여 있어도 된다 (B-17 5번). */
  checkedIngredientIds: readonly number[];
};

/** 쿠팡 검색 링크. g 품목은 검색어에 판매 단계 무게("500g")를 붙인다 (B2-25, domain/coupang-weight.ts). */
function coupangUrlOf(
  item: ShoppingItem,
  ingredient: ShoppingViewIngredient,
): string {
  const query = coupangQueryWithWeight({
    query: ingredient.coupangQuery,
    ingredientName: ingredient.name,
    item,
  });
  return coupangSearchUrl(query, ingredient.name);
}

function coupangProductOf(
  item: ShoppingItem,
  product: SavedCoupangProduct | null,
): ShoppingCoupangProduct | null {
  if (product === null) return null;
  // 일반 품목은 단위가 있고, 단위가 있는 재료의 상품은 1개의 양이 있다 (data/coupang-products.ts가 지킨다).
  // 분량 없는 살 것은 필요량을 셀 수 없어 한 개를 담는다 (B3-34 5번, 팀 기본값 6-1). 상시 재고는 채우지 않는다.
  const fillQuantity =
    item.kind === "quantity" && product.unitAmount !== null
      ? fillQuantityOf(item.unit, item.neededAmount, product.unitAmount)
      : item.kind === "no_amount"
        ? 1
        : null;
  return {
    url: product.url,
    unitAmount: product.unitAmount,
    productName: product.productName,
    fillQuantity,
  };
}

/**
 * 분량 빈 줄이 섞인 품목(B3-72)의 합산 내역: 분량 빈 줄에 amountBlank: true를 단다. 분량 빈 레시피 이름도 고른다
 * (식단 순서, 같은 이름은 한 번). 분량 빈 줄이 없는 품목은 그대로다.
 */
function markBlankUsages(
  item: ShoppingItem,
  usages: readonly ShoppingUsage[],
): { usages: readonly ShoppingUsage[]; blankAmountRecipeNames: string[] } {
  if (item.kind === "stock_check" || item.amountBlank !== true) {
    return { usages, blankAmountRecipeNames: [] };
  }
  const marked = usages.map((usage) =>
    usage.amount === null ? { ...usage, amountBlank: true } : usage,
  );
  const names = [
    ...new Set(
      marked
        .filter((usage) => usage.amountBlank === true)
        .map((usage) => usage.recipeName),
    ),
  ];
  return { usages: marked, blankAmountRecipeNames: names };
}

function toItemView(
  item: ShoppingItem,
  ingredient: ShoppingViewIngredient,
  allUsages: readonly ShoppingUsage[],
  haveAtHome: boolean,
): ShoppingItemView {
  const { usages, blankAmountRecipeNames } = markBlankUsages(item, allUsages);
  const blank =
    blankAmountRecipeNames.length > 0 ? { blankAmountRecipeNames } : {};
  const base: ShoppingItemViewBase = {
    ingredientId: item.ingredientId,
    name: item.name,
    category: item.category,
    coupangUrl: coupangUrlOf(item, ingredient),
    coupangProduct: coupangProductOf(item, ingredient.coupangProduct),
    usages,
    haveAtHome,
  };
  if (item.kind === "stock_check") {
    return { ...base, kind: "stock_check", unit: ingredient.unit };
  }
  if (item.kind === "no_amount")
    return { ...base, kind: "no_amount", unit: null, ...blank };
  return {
    ...base,
    kind: "quantity",
    unit: item.unit,
    neededAmount: item.neededAmount,
    purchase: purchaseOf(item.neededAmount, ingredient.packSize),
    ...blank,
  };
}

/**
 * 한 주의 장보기 화면 값을 만든다.
 * 식단에 든 재료나 레시피가 넘긴 목록에 없으면 넘긴 쪽의 실수이므로 오류를 던진다.
 */
export function buildShoppingListView(
  input: BuildShoppingListViewInput,
): ShoppingListView {
  const { weekStart, today, saved, ingredients, recipeIngredients } = input;
  const header = {
    weekStart,
    today,
    period: weekPeriodOf(weekStart, today),
    weeksFromToday: weeksFromToday(weekStart, today),
  };
  if (saved !== null && saved.plan.weekStart !== weekStart) {
    throw new Error(`다른 주의 식단이다: ${saved.plan.weekStart}`);
  }

  const result = buildShoppingList({ saved, ingredients, recipeIngredients });
  if (!result.ok || saved === null) return { ...header, list: null };

  const byId = new Map(
    ingredients.map((ingredient) => [ingredient.id, ingredient]),
  );
  const usages = shoppingBreakdown(
    saved.plan,
    input.recipes,
    recipeIngredients,
  );
  const checked = new Set(input.checkedIngredientIds);

  return {
    ...header,
    list: {
      categories: result.list.categories.map((group) => ({
        category: group.category,
        items: group.items.map((item) => {
          const ingredient = byId.get(item.ingredientId);
          // buildShoppingList는 ingredients에 있는 재료로만 품목을 만든다.
          if (ingredient === undefined) {
            throw new Error(`재료 목록에 없는 재료다: id ${item.ingredientId}`);
          }
          return toItemView(
            item,
            ingredient,
            usages.get(item.ingredientId) ?? [],
            checked.has(item.ingredientId),
          );
        }),
      })),
    },
  };
}
