import { describe, expect, it } from "vitest";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { rowLabelOf, secondLineOf } from "./item-second-line.ts";

const SEARCH =
  "https://www.coupang.com/np/search?q=%EB%8F%BC%EC%A7%80%20%EB%AA%A9%EC%82%B4%20%EA%B5%AC%EC%9D%B4%EC%9A%A9%20500g";
const moksal = {
  ingredientId: 11,
  name: "목살",
  category: "protein",
  coupangUrl: SEARCH,
  coupangProduct: null,
  usages: [],
  haveAtHome: false,
  kind: "quantity",
  unit: "g",
  neededAmount: 510,
  purchase: { amount: 510, packs: null },
} as ShoppingItemView;
const powder = {
  ingredientId: 30,
  name: "단백질 파우더",
  category: "veg_seasoning",
  coupangUrl: "https://www.coupang.com/np/search?q=x",
  coupangProduct: {
    url: "https://www.coupang.com/vp/products/1",
    unitAmount: 30,
    fillQuantity: null,
  },
  usages: [],
  haveAtHome: false,
  kind: "stock_check",
  unit: "스쿱",
} as ShoppingItemView;

describe("design-v2 20.4: 둘째 줄과 줄 이름", () => {
  it("저장하지 않은 품목: 검색어", () => {
    expect(secondLineOf(moksal)).toBe("검색: 돼지 목살 구이용 500g");
    expect(rowLabelOf(moksal, "510 g", false)).toBe(
      "목살 510 g, 검색 돼지 목살 구이용 500g, 쿠팡에서 열기",
    );
  });

  it("상품을 저장한 일반 품목: 1개의 양과 채울 수", () => {
    const saved = {
      ...moksal,
      coupangProduct: {
        url: "https://www.coupang.com/vp/products/1",
        unitAmount: 500,
        fillQuantity: 1,
      },
    } as ShoppingItemView;
    expect(secondLineOf(saved)).toBe("저장한 상품 · 1개 500 g · 1개 채움");
    expect(rowLabelOf(saved, "510 g", true)).toBe(
      "목살 510 g, 저장한 상품, 1개 500 g, 1개 채움, 열어봄, 쿠팡에서 열기",
    );
    // 모두 담기 (20.13-3): 담음이면 열어봄은 빠지고, 확인 필요는 열어봄 앞
    expect(rowLabelOf(saved, "510 g", true, "added")).toBe(
      "목살 510 g, 저장한 상품, 1개 500 g, 1개 채움, 담음, 쿠팡에서 열기",
    );
    expect(rowLabelOf(saved, "510 g", true, "unconfirmed")).toBe(
      "목살 510 g, 저장한 상품, 1개 500 g, 1개 채움, 확인 필요, 열어봄, 쿠팡에서 열기",
    );
  });

  it("상품을 저장한 재고 확인 품목: 수량은 직접", () => {
    expect(secondLineOf(powder)).toBe("저장한 상품 · 수량은 직접");
    expect(rowLabelOf(powder, null, false)).toBe(
      "단백질 파우더 재고 확인, 저장한 상품, 수량은 직접, 쿠팡에서 열기",
    );
  });
});

describe("design-v3 40.5: 분량 없는 살 것 줄", () => {
  const matsul = {
    ingredientId: 40,
    name: "맛술",
    category: "veg_seasoning",
    coupangUrl: "https://www.coupang.com/np/search?q=%EB%A7%9B%EC%88%A0",
    coupangProduct: null,
    usages: [],
    haveAtHome: false,
    kind: "no_amount",
    unit: null,
  } as ShoppingItemView;

  it("상품을 저장하지 않으면 검색", () => {
    expect(secondLineOf(matsul)).toBe("검색: 맛술");
    expect(rowLabelOf(matsul, "분량 없음", false)).toBe(
      "맛술 분량 없음, 검색 맛술, 쿠팡에서 열기",
    );
  });

  it("상품을 저장하면 1개의 양 없이 1개 채움", () => {
    const saved = {
      ...matsul,
      coupangProduct: {
        url: "https://www.coupang.com/vp/products/9",
        unitAmount: null,
        fillQuantity: 1,
      },
    } as ShoppingItemView;
    expect(secondLineOf(saved)).toBe("저장한 상품 · 1개 채움");
    expect(rowLabelOf(saved, "분량 없음", true)).toBe(
      "맛술 분량 없음, 저장한 상품, 1개 채움, 열어봄, 쿠팡에서 열기",
    );
  });
});
