/**
 * "모두 담기"(F2-41, design-v2 20.13-3)의 대상과 빠지는 품목. 서버가 준 품목을 나누기만 한다 (수량은 서버의 fillQuantity 그대로).
 * 서비스 워커(시작할 때 다시 확인)와 콘텐츠 스크립트(단추의 수, 누르기 전 확인)가 같은 함수를 쓴다.
 *
 * 대상: 살 목록(집에 있음이 아님)의 일반 품목 중 상품을 저장했고(채울 수량이 있음), 오늘 이 주에 이미 담지 않은 것. 서버 순서대로.
 * 빠지는 것: 집에 있음, 재고 확인(상시 재고), 상품을 저장하지 않음, 이미 담음(담음·확인 필요).
 */
import type { ShoppingListView } from "../../domain/shopping-list-view.ts";

/** 오늘 이 주에 "모두 담기"로 담은 품목 (design-v2 20.13-3 "두 번 담기 막기"). 확인 필요도 다시 담지 않는다 */
export type CartMark = "added" | "unconfirmed";

export type CartMarkEntry = { ingredientId: number; mark: CartMark };

export type CartTarget = {
  ingredientId: number;
  name: string;
  /** 채울 수량 (B2-34) */
  quantity: number;
  /** 저장한 상품 주소 (서버가 맞춘 모양) */
  productUrl: string;
};

export type CartExcluded = {
  home: number;
  stock: number;
  noProduct: number;
  already: number;
};

export type CartTargets = { targets: CartTarget[]; excluded: CartExcluded };

export function cartTargetsOf(
  list: NonNullable<ShoppingListView["list"]>,
  marks: readonly CartMarkEntry[],
): CartTargets {
  const marked = new Set(marks.map((entry) => entry.ingredientId));
  const targets: CartTarget[] = [];
  const excluded: CartExcluded = {
    home: 0,
    stock: 0,
    noProduct: 0,
    already: 0,
  };
  for (const item of list.categories.flatMap((c) => c.items)) {
    const product = item.coupangProduct;
    if (item.haveAtHome) excluded.home += 1;
    else if (item.kind === "stock_check") excluded.stock += 1;
    else if (product === null || product.fillQuantity === null)
      excluded.noProduct += 1;
    else if (marked.has(item.ingredientId)) excluded.already += 1;
    else
      targets.push({
        ingredientId: item.ingredientId,
        name: item.name,
        quantity: product.fillQuantity,
        productUrl: product.url,
      });
  }
  return { targets, excluded };
}
