/**
 * 단위 테스트용 장보기 목록 만들기 (cart-targets.test.ts). PC 확장의 가짜 서버(src/background/testing/fake-api.ts)를
 * F3-45로 지우며 이 두 함수만 그대로 옮겼다.
 */
import type {
  ShoppingItemView,
  ShoppingListView,
} from "../../../domain/shopping-list-view.ts";

export function shoppingView(
  weekStart: string,
  weeksFromToday: number,
  confirmed: boolean,
  items: ShoppingItemView[] = [],
): ShoppingListView {
  return {
    weekStart,
    today: "2026-12-06",
    period: weeksFromToday === 0 ? "current" : "future",
    weeksFromToday,
    list: confirmed
      ? {
          categories: [
            { category: "protein", items },
            { category: "carb", items: [] },
            { category: "veg_seasoning", items: [] },
          ],
        }
      : null,
  };
}

/** 장보기 품목 하나 (일반 품목, g). 주소를 바꿔 "쿠팡 주소가 아님"을 만들 수 있다 */
export function shoppingItem(
  ingredientId: number,
  name: string,
  coupangUrl = `https://www.coupang.com/np/search?q=${encodeURIComponent(name)}`,
): ShoppingItemView {
  return {
    ingredientId,
    name,
    category: "protein",
    coupangUrl,
    coupangProduct: null,
    usages: [],
    haveAtHome: false,
    kind: "quantity",
    unit: "g",
    neededAmount: 510,
    purchase: { amount: 510, packs: null },
  };
}
