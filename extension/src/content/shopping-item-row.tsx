import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { formatPurchase, searchQueryOf } from "./shopping-format.ts";

type Props = { item: ShoppingItemView };

/**
 * 살 목록의 줄 (design-v2 20.4). 첫 줄 이름 + 살 양(재고 확인 품목은 알약), 둘째 줄 누르면 열리는 것.
 * F2-28에서는 아직 누를 수 없다: 누르면 쿠팡을 여는 동작은 F2-29, 저장한 상품 줄과 "…" 메뉴는 F2-38·F2-39
 * (B2-23·B2-34 API가 나오면). 지금은 모든 품목이 "검색: {검색어}"다.
 */
export function ShoppingItemRow({ item }: Props) {
  return (
    <li className="item" data-ingredient-id={item.ingredientId}>
      <div className="item-first">
        <span className="item-name">{item.name}</span>
        {item.kind === "quantity" ? (
          <span className="item-amount">
            {formatPurchase(item.purchase, item.unit)}
          </span>
        ) : (
          <span className="pill">재고 확인</span>
        )}
      </div>
      <p className="item-second">검색: {searchQueryOf(item.coupangUrl)}</p>
    </li>
  );
}
