import { describe, expect, it } from "vitest";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { summarizeShoppingList } from "./shopping-summary.ts";

// 품목 값은 서버 응답 모양 그대로다. be가 B2-23에서 더하는 coupangProduct는 이 셈과 상관없어 null로 둔다
// (그 칸이 있기 전·후의 domain/ 타입 어느 쪽에서도 컴파일되게 단언으로 맞춘다).
function quantity(id: number, haveAtHome: boolean): ShoppingItemView {
  return {
    coupangProduct: null,
    ingredientId: id,
    name: `재료${id}`,
    category: "protein",
    coupangUrl: "https://www.coupang.com/np/search?q=x",
    usages: [],
    haveAtHome,
    kind: "quantity",
    unit: "g",
    neededAmount: 100,
    purchase: { amount: 100, packs: null },
  } as ShoppingItemView;
}
function stock(id: number, haveAtHome: boolean): ShoppingItemView {
  return {
    coupangProduct: null,
    ingredientId: id,
    name: `재고${id}`,
    category: "veg_seasoning",
    coupangUrl: "https://www.coupang.com/np/search?q=y",
    usages: [],
    haveAtHome,
    kind: "stock_check",
    unit: null,
  };
}

describe("design-v2 20.3: 개수 줄과 묶음 (앱 3.2와 같은 셈)", () => {
  it("살 것·재고 확인·집에 있음을 세고, 체크한 품목은 집에 있음 묶음으로", () => {
    const summary = summarizeShoppingList({
      categories: [
        { category: "protein", items: [quantity(1, false), quantity(2, true)] },
        { category: "carb", items: [quantity(3, true)] },
        {
          category: "veg_seasoning",
          items: [quantity(4, false), stock(5, false), stock(6, true)],
        },
      ],
    });
    expect([summary.buy, summary.stock, summary.home]).toEqual([2, 1, 3]);
    // 체크하지 않은 품목이 없는 카테고리(탄수화물)는 제목까지 없다
    expect(summary.categories.map((c) => c.category)).toEqual([
      "protein",
      "veg_seasoning",
    ]);
    expect(summary.categories[1]?.items.map((i) => i.ingredientId)).toEqual([
      4, 5,
    ]);
    expect(summary.homeItems.map((i) => i.ingredientId)).toEqual([2, 3, 6]);
  });

  it("전 품목 집에 있음이면 카테고리가 없다 (살 것이 없습니다)", () => {
    const summary = summarizeShoppingList({
      categories: [{ category: "protein", items: [quantity(1, true)] }],
    });
    expect(summary.categories).toEqual([]);
    expect([summary.buy, summary.stock, summary.home]).toEqual([0, 0, 1]);
  });
});
