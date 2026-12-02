/**
 * 장보기 테스트용 서버 응답의 list (ShoppingListView["list"]). 값은 서버가 줄 값을 손으로 적은 것이다.
 * 앱은 구매량·합산을 다시 계산하지 않으므로 테스트도 서버 값이 그대로 보이는지만 본다.
 */
import type { ShoppingListView } from "../../../../domain/shopping-list-view.ts";

const COUPANG = "https://www.coupang.com/np/search?q=";

/** 예시 주(2026-11-30)의 목록: 목살 510 g, 두부 1.5모 → 2모, 계란 18개 → 10구 2판, 상시 재고 둘 */
export function exampleShoppingList(): NonNullable<ShoppingListView["list"]> {
  return {
    categories: [
      {
        category: "protein",
        items: [
          {
            ingredientId: 1,
            name: "목살",
            category: "protein",
            kind: "quantity",
            unit: "g",
            neededAmount: 510,
            purchase: { amount: 510, packs: null },
            coupangUrl: `${COUPANG}${encodeURIComponent("돼지 목살 구이용 500g")}`,
            coupangProduct: null,
            haveAtHome: false,
            usages: [
              {
                date: "2026-11-30",
                weekday: "mon",
                slot: "lunch",
                recipeName: "제육볶음 + 밥",
                twoMeals: false,
                amount: 180,
              },
              {
                date: "2026-11-30",
                weekday: "mon",
                slot: "dinner",
                recipeName: "돼지 목살 구이 + 밥",
                twoMeals: false,
                amount: 330,
              },
            ],
          },
          {
            ingredientId: 2,
            name: "두부",
            category: "protein",
            kind: "quantity",
            unit: "모",
            neededAmount: 1.5,
            purchase: { amount: 2, packs: null },
            coupangUrl: `${COUPANG}${encodeURIComponent("두부")}`,
            coupangProduct: null,
            haveAtHome: false,
            usages: [
              {
                date: "2026-12-02",
                weekday: "wed",
                slot: "lunch",
                recipeName: "두부 김치찌개 + 밥",
                twoMeals: false,
                amount: 1.5,
              },
            ],
          },
          {
            ingredientId: 3,
            name: "계란",
            category: "protein",
            kind: "quantity",
            unit: "개",
            neededAmount: 18,
            purchase: { amount: 20, packs: [{ size: 10, count: 2 }] },
            coupangUrl: `${COUPANG}${encodeURIComponent("계란")}`,
            coupangProduct: null,
            haveAtHome: false,
            usages: [],
          },
          {
            ingredientId: 4,
            name: "단백질 파우더",
            category: "protein",
            kind: "stock_check",
            unit: "스쿱",
            coupangUrl: `${COUPANG}${encodeURIComponent("단백질 파우더")}`,
            coupangProduct: null,
            haveAtHome: false,
            usages: [],
          },
        ],
      },
      {
        category: "carb",
        items: [
          {
            ingredientId: 5,
            name: "현미밥",
            category: "carb",
            kind: "quantity",
            unit: "개",
            neededAmount: 12,
            purchase: { amount: 12, packs: null },
            coupangUrl: `${COUPANG}${encodeURIComponent("현미밥")}`,
            coupangProduct: null,
            haveAtHome: false,
            usages: [],
          },
        ],
      },
      {
        category: "veg_seasoning",
        items: [
          {
            ingredientId: 6,
            name: "다진마늘",
            category: "veg_seasoning",
            kind: "stock_check",
            unit: null,
            coupangUrl: `${COUPANG}${encodeURIComponent("다진마늘")}`,
            coupangProduct: null,
            haveAtHome: false,
            usages: [],
          },
        ],
      },
    ],
  };
}
