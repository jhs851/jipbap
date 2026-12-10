import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { cartUnitOf } from "../../../extension/src/cart-targets.ts";
import type { CartRunItem } from "./cart-run-model";
import type { CartExcluded } from "./cart-run-text";
import { productIdOfPage } from "./page-message";

/** 대상 품목을 담기 품목으로 (개수는 계산값 = 서버 fillQuantity, 확인을 열 때마다 여기서 시작 — 20.15) */
export function cartRunItemsOf(
  targets: readonly ShoppingItemView[],
): CartRunItem[] {
  return targets.flatMap((target) => {
    const product = target.coupangProduct;
    if (product === null || product.fillQuantity === null) return [];
    const itemUnit = target.kind === "quantity" ? target.unit : null;
    const unitAmount = target.kind === "quantity" ? product.unitAmount : null;
    return [
      {
        ingredientId: target.ingredientId,
        name: target.name,
        count: product.fillQuantity,
        original: product.fillQuantity,
        cartUnit: cartUnitOf(itemUnit, unitAmount),
        itemUnit,
        unitAmount,
        productUrl: product.url,
        // 서버가 맞춘 상품 주소라 늘 있다. 없으면 상품 화면이 열리지 않음으로 끝난다
        productId: productIdOfPage(product.url) ?? "",
        // B3-55 전 서버는 칸이 없다 — 없음은 null과 같다 (api-v3 12.3)
        savedName: product.productName ?? null,
      },
    ];
  });
}

/**
 * 빠지는 품목 (20.15 "누르기 전 확인" 3번): 재고 확인, 상품을 저장하지 않은 품목, 집에 있음, 이미 담은 품목.
 * 이번에 뺌은 확인에서 센다.
 */
export function cartExcludedOf(input: {
  items: readonly ShoppingItemView[];
  haveAtHomeOf: (item: ShoppingItemView) => boolean;
  cartedToday: ReadonlySet<number>;
}): Omit<CartExcluded, "skipped"> {
  const { items, haveAtHomeOf, cartedToday } = input;
  const buyable = items.filter((item) => item.kind !== "stock_check");
  const saved = buyable.filter((item) => item.coupangProduct !== null);
  const home = saved.filter((item) => haveAtHomeOf(item));
  return {
    stock: items.length - buyable.length,
    noProduct: buyable.length - saved.length,
    home: home.length,
    already: saved.filter(
      (item) => !haveAtHomeOf(item) && cartedToday.has(item.ingredientId),
    ).length,
  };
}
