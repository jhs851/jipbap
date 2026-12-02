import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { CheckMarkIcon } from "./icons/check-mark-icon.tsx";
import { formatPurchase, NO_AMOUNT } from "./shopping-format.ts";

type Props = { item: ShoppingItemView };

/** 집에 있음 줄 (design-v2 20.4): 읽기 전용 체크 + 이름 + 살 양. 누를 수 없다 (확장은 체크를 바꾸지 않는다, F2-28 3번) */
export function AtHomeRow({ item }: Props) {
  const amount =
    item.kind === "quantity"
      ? formatPurchase(item.purchase, item.unit)
      : item.kind === "no_amount"
        ? NO_AMOUNT
        : "재고 확인";
  return (
    <li
      className="home-item"
      data-ingredient-id={item.ingredientId}
      aria-label={`${item.name}, 집에 있음`}
    >
      <span className="home-check" aria-hidden="true">
        <CheckMarkIcon />
      </span>
      <span className="home-name">{item.name}</span>
      <span className="home-amount">{amount}</span>
    </li>
  );
}
