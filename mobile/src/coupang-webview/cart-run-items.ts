import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { cartUnitOf } from "../../../extension/src/cart-targets.ts";
import type { CartRunItem } from "./cart-run-model";
import type { CartExcluded } from "./cart-run-text";
import { productIdOfPage } from "./page-message";

/**
 * 대상 품목을 담기 품목으로. 일반 줄을 모두 먼저, 그 뒤에 재고 확인 줄 (20.15 2번 순서, 두 무리 안은 받은 차례).
 * - 일반 줄: 개수는 계산값 = 서버 fillQuantity, 확인을 열 때마다 여기서 시작 (20.15)
 * - 재고 확인 줄 (바-11): 처음 값 0, 계산값 없음. 크기·1개의 양을 쓰지 않아 분량 없는 살 것과 같이 담는다(★33, 단위는 늘 `개`)
 */
export function cartRunItemsOf(
  targets: readonly ShoppingItemView[],
  stockTargets: readonly ShoppingItemView[],
): CartRunItem[] {
  const general = targets.flatMap((target) => {
    const product = target.coupangProduct;
    if (target.kind === "stock_check") return [];
    if (product === null || product.fillQuantity === null) return [];
    const itemUnit = target.kind === "quantity" ? target.unit : null;
    const unitAmount = target.kind === "quantity" ? product.unitAmount : null;
    return [
      {
        ...productPartOf(target, product),
        count: product.fillQuantity,
        original: product.fillQuantity,
        stockCheck: false,
        cartUnit: cartUnitOf(itemUnit, unitAmount),
        itemUnit,
        unitAmount,
      },
    ];
  });
  const stock = stockTargets.flatMap((target) => {
    const product = target.coupangProduct;
    if (target.kind !== "stock_check" || product === null) return [];
    return [
      {
        ...productPartOf(target, product),
        count: 0,
        original: 0,
        stockCheck: true,
        cartUnit: cartUnitOf(null, null),
        itemUnit: null,
        unitAmount: null,
      },
    ];
  });
  return [...general, ...stock];
}

function productPartOf(
  target: ShoppingItemView,
  product: NonNullable<ShoppingItemView["coupangProduct"]>,
): Pick<
  CartRunItem,
  "ingredientId" | "name" | "productUrl" | "productId" | "savedName"
> {
  return {
    ingredientId: target.ingredientId,
    name: target.name,
    productUrl: product.url,
    // 서버가 맞춘 상품 주소라 늘 있다. 없으면 상품 화면이 열리지 않음으로 끝난다
    productId: productIdOfPage(product.url) ?? "",
    // B3-55 전 서버는 칸이 없다 — 없음은 null과 같다 (api-v3 12.3)
    savedName: product.productName ?? null,
  };
}

/**
 * 빠지는 품목 중 장보기에서 정해지는 것 (20.15 "빠지는 품목의 셈" 표 ①~③, 품목마다 위에서부터 처음 맞는 줄 하나에만 센다).
 * - ① 상품을 저장하지 않음(집에 있음이어도): 일반 → 상품을 저장하지 않은 품목, 상시 재고 → 재고 확인 (㉡)
 * - ② 상품을 저장했고 집에 있음 → 집에 있음 (일반·상시 재고 모두)
 * - ③ 그 밖에 이 기기에서 오늘 담음 → 이미 담은 품목 (일반·상시 재고 모두)
 * ④(개수 0인 줄: 일반 → 이번에 뺌, 재고 확인 줄 → 재고 확인 ㉠)는 확인·결과에서 그때의 개수로 더한다.
 * 그래서 여기의 stock은 ㉡뿐이다 (바-11 전의 "상시 재고 전체 수"가 아니다).
 */
export function cartExcludedOf(input: {
  items: readonly ShoppingItemView[];
  haveAtHomeOf: (item: ShoppingItemView) => boolean;
  cartedToday: ReadonlySet<number>;
}): Omit<CartExcluded, "skipped"> {
  const { items, haveAtHomeOf, cartedToday } = input;
  const unsaved = items.filter((item) => item.coupangProduct === null);
  const saved = items.filter((item) => item.coupangProduct !== null);
  const home = saved.filter((item) => haveAtHomeOf(item));
  return {
    stock: unsaved.filter((item) => item.kind === "stock_check").length,
    noProduct: unsaved.filter((item) => item.kind !== "stock_check").length,
    home: home.length,
    already: saved.filter(
      (item) => !haveAtHomeOf(item) && cartedToday.has(item.ingredientId),
    ).length,
  };
}
