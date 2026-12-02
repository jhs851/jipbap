import { describe, expect, it } from "vitest";
import type { ShoppingItemView } from "../../domain/shopping-list-view.ts";
import { shoppingItem, shoppingView } from "./background/testing/fake-api.ts";
import { cartTargetsOf, cartUnitOf } from "./cart-targets.ts";

function saved(
  item: ShoppingItemView,
  fillQuantity: number | null,
  id = item.ingredientId,
): ShoppingItemView {
  return {
    ...item,
    coupangProduct: {
      url: `https://www.coupang.com/vp/products/${id}`,
      unitAmount: 500,
      fillQuantity,
    },
  };
}

const MOKSAL = saved(shoppingItem(1, "목살"), 1);
const TOFU = saved(shoppingItem(2, "두부"), 2);
const RICE = saved(shoppingItem(3, "현미밥"), 3);
const ONION = shoppingItem(4, "양파");
const POWDER: ShoppingItemView = {
  ...saved(shoppingItem(5, "단백질 파우더"), null),
  kind: "stock_check",
  unit: "스쿱",
};
const EGG = { ...saved(shoppingItem(6, "계란"), 1), haveAtHome: true };

function listOf(items: ShoppingItemView[]) {
  const list = shoppingView("2026-12-07", 1, true, items).list;
  if (list === null) throw new Error("목록이 없다");
  return list;
}

describe("수량 단위 (묶음 옵션 이름도 이 단위로 찾는다)", () => {
  it("상품 1개에 품목 1단위가 들었으면 품목 단위, 아니면 상품 개수 개", () => {
    expect(cartUnitOf("모", 1)).toBe("모");
    expect(cartUnitOf("구", 15)).toBe("개");
    expect(cartUnitOf("g", 500)).toBe("개");
    expect(cartUnitOf("g", 1)).toBe("개");
  });
});

describe("F2-41 1번: 모두 담기의 대상과 빠지는 품목", () => {
  it("상품을 저장했고 집에 있음이 아닌 일반 품목만 서버 순서대로. 나머지는 이유별로 센다", () => {
    expect(
      cartTargetsOf(listOf([MOKSAL, ONION, TOFU, POWDER, EGG, RICE]), []),
    ).toEqual({
      targets: [
        {
          ingredientId: 1,
          name: "목살",
          quantity: 1,
          unit: "개",
          productUrl: "https://www.coupang.com/vp/products/1",
        },
        {
          ingredientId: 2,
          name: "두부",
          quantity: 2,
          unit: "개",
          productUrl: "https://www.coupang.com/vp/products/2",
        },
        {
          ingredientId: 3,
          name: "현미밥",
          quantity: 3,
          unit: "개",
          productUrl: "https://www.coupang.com/vp/products/3",
        },
      ],
      excluded: { home: 1, stock: 1, noProduct: 1, already: 0 },
    });
  });

  it("F2-41 5번: 오늘 담은 품목(확인 필요 포함)은 빠지고 이미 담은 품목으로 센다", () => {
    const { targets, excluded } = cartTargetsOf(listOf([MOKSAL, TOFU, RICE]), [
      { ingredientId: 1, mark: "added" },
      { ingredientId: 3, mark: "unconfirmed" },
    ]);
    expect(targets.map((t) => t.name)).toEqual(["두부"]);
    expect(excluded.already).toBe(2);
  });

  it("집에 있음인 상시 재고는 집에 있음으로만 센다 (두 번 세지 않는다)", () => {
    const { excluded } = cartTargetsOf(
      listOf([{ ...POWDER, haveAtHome: true }]),
      [],
    );
    expect(excluded).toEqual({ home: 1, stock: 0, noProduct: 0, already: 0 });
  });
});

describe("design-v3 40.5: 분량 없는 살 것의 모두 담기", () => {
  const noAmount = (
    id: number,
    name: string,
    extra: Partial<ShoppingItemView> = {},
  ) =>
    ({
      ...shoppingItem(id, name),
      kind: "no_amount",
      unit: null,
      ...extra,
    }) as ShoppingItemView;

  it("상품을 저장했으면 1개로 대상, 저장하지 않았으면 상품 없음, 집에 있음이면 집에 있음으로 센다", () => {
    const matsul = noAmount(40, "맛술", {
      coupangProduct: {
        url: "https://www.coupang.com/vp/products/40",
        unitAmount: null,
        fillQuantity: 1,
      },
    });
    const sesame = noAmount(41, "참깨");
    const vinegar = noAmount(42, "식초", {
      haveAtHome: true,
      coupangProduct: {
        url: "https://www.coupang.com/vp/products/42",
        unitAmount: null,
        fillQuantity: 1,
      },
    });
    const result = cartTargetsOf(listOf([matsul, sesame, vinegar]), []);
    expect(result.targets).toEqual([
      {
        ingredientId: 40,
        name: "맛술",
        quantity: 1,
        unit: "개",
        productUrl: "https://www.coupang.com/vp/products/40",
      },
    ]);
    expect(result.excluded).toMatchObject({ noProduct: 1, home: 1 });
  });
});
