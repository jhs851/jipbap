/**
 * 확장 목록의 묶음과 개수 (design-v2 20.3, 앱 3.2와 같은 셈). 서버가 준 품목을 나누기만 한다. 다시 계산하지 않는다.
 * - 살 것 = 체크하지 않은 일반 품목 수, 재고 확인 = 체크하지 않은 상시 재고 품목 수, 집에 있음 = 체크한 품목 수
 * - 카테고리 묶음에는 체크하지 않은 품목만, 체크한 품목은 "집에 있음" 묶음으로 (서버 순서 그대로)
 */
import type {
  ShoppingCategoryView,
  ShoppingItemView,
  ShoppingListView,
} from "../../../domain/shopping-list-view.ts";

export type ShoppingSummary = {
  buy: number;
  stock: number;
  home: number;
  /** 체크하지 않은 품목이 하나라도 있는 카테고리만 */
  categories: ShoppingCategoryView[];
  homeItems: ShoppingItemView[];
};

export function summarizeShoppingList(
  list: NonNullable<ShoppingListView["list"]>,
): ShoppingSummary {
  const categories: ShoppingCategoryView[] = [];
  const homeItems: ShoppingItemView[] = [];
  let buy = 0;
  let stock = 0;
  for (const category of list.categories) {
    const toBuy = category.items.filter((item) => !item.haveAtHome);
    homeItems.push(...category.items.filter((item) => item.haveAtHome));
    for (const item of toBuy) {
      if (item.kind === "quantity") buy += 1;
      else stock += 1;
    }
    if (toBuy.length > 0) categories.push({ ...category, items: toBuy });
  }
  return { buy, stock, home: homeItems.length, categories, homeItems };
}
