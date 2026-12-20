/**
 * 바-11 계산 예 (docs/tickets-v3.md "바-11 계산 예", design-v3 54.19)의 장보기 목록. 값은 서버가 줄 값을 손으로 적은 것이다.
 * 목살 2·두부 4(일반), 김치·단백질 파우더(상품 저장한 상시 재고), 고추장(집에 있음), 올리브유(오늘 담음 — 담은 기록은 테스트가 넣는다),
 * 다진마늘, 소금·후추(상품 없는 상시 재고 두 품목).
 */
import type {
  ShoppingItemView,
  ShoppingListView,
} from "../../../../domain/shopping-list-view.ts";

const SEARCH = "https://www.coupang.com/np/search?q=";
export const PRODUCT = {
  pork: "https://www.coupang.com/vp/products/7001",
  tofu: "https://www.coupang.com/vp/products/7002",
  powder: "https://www.coupang.com/vp/products/7004",
  kimchi: "https://www.coupang.com/vp/products/7010",
  gochujang: "https://www.coupang.com/vp/products/7011",
  oliveOil: "https://www.coupang.com/vp/products/7012",
} as const;
export const STOCK_ID = {
  powder: 4,
  garlic: 6,
  kimchi: 10,
  gochujang: 11,
  oliveOil: 12,
  saltPepper: 13,
} as const;

function stock(
  ingredientId: number,
  name: string,
  url: string | null,
  overrides: Partial<ShoppingItemView> = {},
): ShoppingItemView {
  return {
    ingredientId,
    name,
    category: "veg_seasoning",
    kind: "stock_check",
    unit: null,
    coupangUrl: `${SEARCH}${encodeURIComponent(name)}`,
    coupangProduct:
      url === null
        ? null
        : {
            url,
            unitAmount: null,
            productName: `${name} 상품`,
            fillQuantity: null,
          },
    haveAtHome: false,
    usages: [],
    ...overrides,
  } as ShoppingItemView;
}

export function stockCartExample(): NonNullable<ShoppingListView["list"]> {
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
            neededAmount: 1000,
            purchase: { amount: 1000, packs: null },
            coupangUrl: `${SEARCH}${encodeURIComponent("목살")}`,
            coupangProduct: {
              url: PRODUCT.pork,
              unitAmount: 500,
              productName: "곰곰 국내산 돼지 목살 구이용 500g",
              fillQuantity: 2,
            },
            haveAtHome: false,
            usages: [],
          },
          {
            ingredientId: 2,
            name: "두부",
            category: "protein",
            kind: "quantity",
            unit: "모",
            neededAmount: 4,
            purchase: { amount: 4, packs: null },
            coupangUrl: `${SEARCH}${encodeURIComponent("두부")}`,
            coupangProduct: {
              url: PRODUCT.tofu,
              unitAmount: 1,
              productName: "국산콩 두부 1모",
              fillQuantity: 4,
            },
            haveAtHome: false,
            usages: [],
          },
        ],
      },
      {
        category: "veg_seasoning",
        items: [
          stock(STOCK_ID.kimchi, "김치", PRODUCT.kimchi),
          // 합산 내역에 스쿱이 있어도 필요량으로 계산하지 않는다 (495행 Q3 A)
          stock(STOCK_ID.powder, "단백질 파우더", PRODUCT.powder, {
            unit: "스쿱",
            usages: [
              {
                date: "2026-11-30",
                weekday: "mon",
                slot: "snack",
                recipeName: "단백질 셰이크",
                twoMeals: false,
                amount: 3,
              },
            ],
          }),
          stock(STOCK_ID.gochujang, "고추장", PRODUCT.gochujang, {
            haveAtHome: true,
          }),
          stock(STOCK_ID.oliveOil, "올리브유", PRODUCT.oliveOil),
          stock(STOCK_ID.garlic, "다진마늘", null),
          stock(STOCK_ID.saltPepper, "소금·후추", null),
        ],
      },
    ],
  };
}

/** 계산 예에서 목록의 품목만 바꾼다 */
export function withItems(
  list: NonNullable<ShoppingListView["list"]>,
  change: (item: ShoppingItemView) => ShoppingItemView,
): NonNullable<ShoppingListView["list"]> {
  return {
    categories: list.categories.map((category) => ({
      ...category,
      items: category.items.map(change),
    })),
  };
}
