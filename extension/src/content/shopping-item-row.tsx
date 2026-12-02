import { useRef } from "react";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { CheckMarkIcon } from "./icons/check-mark-icon.tsx";
import { MoreIcon } from "./icons/more-icon.tsx";
import { useItemActions } from "./item-actions-context.ts";
import { ItemMenu } from "./item-menu.tsx";
import {
  CART_MARK_LABELS,
  rowLabelOf,
  secondLineOf,
} from "./item-second-line.ts";
import { RemoveConfirm } from "./remove-confirm.tsx";
import { SaveProductForm } from "./save-product-form.tsx";
import { formatPurchase, NO_AMOUNT } from "./shopping-format.ts";

type Props = { item: ShoppingItemView };

/**
 * 살 목록의 줄 (design-v2 20.4). 줄 전체가 누르는 단추다("…" 빼고): 누르면 지금 탭이 쿠팡으로 옮겨 간다 (F2-29·F2-39).
 * 첫 줄 이름 + 살 양(재고 확인 품목은 알약), 둘째 줄 누르면 열리는 것(저장한 상품 / 검색) + 열어봄(20.5).
 * 오른쪽 끝 "…"은 상품 저장·바꾸기·검색·지우기 메뉴 (20.6, F2-38).
 */
export function ShoppingItemRow({ item }: Props) {
  const actions = useItemActions();
  const moreRef = useRef<HTMLButtonElement>(null);
  const opened = actions.opened.includes(item.ingredientId);
  const cartMark =
    actions.cartMarks.find((entry) => entry.ingredientId === item.ingredientId)
      ?.mark ?? null;
  const active =
    actions.active?.ingredientId === item.ingredientId
      ? actions.active.mode
      : null;
  const amount =
    item.kind === "quantity" ? formatPurchase(item.purchase, item.unit) : null;

  function closeAndFocusMore() {
    actions.setActive(null);
    requestAnimationFrame(() => moreRef.current?.focus());
  }

  return (
    <li className="item" data-ingredient-id={item.ingredientId}>
      <div className="item-row">
        <button
          type="button"
          className="item-button"
          aria-label={rowLabelOf(
            item,
            item.kind === "no_amount" ? NO_AMOUNT : amount,
            opened,
            cartMark,
          )}
          disabled={actions.busy}
          onClick={() => actions.openItem(item.ingredientId)}
        >
          <span className="item-first">
            <span className="item-name">{item.name}</span>
            {item.kind === "no_amount" ? (
              // 분량 없는 살 것: 알약이 아닌 글자 (design-v3 40.5)
              <span className="item-no-amount">{NO_AMOUNT}</span>
            ) : amount === null ? (
              <span className="pill">재고 확인</span>
            ) : (
              <span className="item-amount">{amount}</span>
            )}
          </span>
          {active === "remove" ? null : (
            <span className="item-second">
              {secondLineOf(item)}
              {cartMark === null ? null : (
                <span className={`cart-row-mark cart-row-mark-${cartMark}`}>
                  {cartMark === "added" ? "✓" : "?"}{" "}
                  {CART_MARK_LABELS[cartMark]}
                </span>
              )}
              {opened && cartMark !== "added" ? (
                <span className="opened">
                  <CheckMarkIcon />
                  열어봄
                </span>
              ) : null}
            </span>
          )}
        </button>
        <button
          ref={moreRef}
          type="button"
          className="more-button"
          aria-label={`${item.name} 상품 관리`}
          aria-haspopup="menu"
          aria-expanded={active === "menu"}
          disabled={actions.busy}
          onClick={() =>
            actions.setActive(
              active === "menu"
                ? null
                : { ingredientId: item.ingredientId, mode: "menu" },
            )
          }
        >
          <MoreIcon />
        </button>
      </div>
      {active === "menu" ? (
        <ItemMenu item={item} onClose={closeAndFocusMore} />
      ) : null}
      {active === "remove" ? (
        <RemoveConfirm item={item} onClose={closeAndFocusMore} />
      ) : null}
      {active === "save" ? (
        <SaveProductForm item={item} onClose={closeAndFocusMore} />
      ) : null}
    </li>
  );
}
