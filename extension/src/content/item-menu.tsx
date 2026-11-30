import { type KeyboardEvent, useEffect, useRef } from "react";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import {
  currentPageIsProduct,
  currentPageIsSavedProduct,
} from "./current-page.ts";
import { useItemActions } from "./item-actions-context.ts";

type Props = {
  item: ShoppingItemView;
  /** 닫고 "…" 단추로 초점을 돌린다 */
  onClose: () => void;
};

type Entry = {
  label: string;
  /** 누를 수 없을 때 아래 줄 (흐리게) */
  disabledReason: string | null;
  danger?: boolean;
  onSelect: () => void;
};

/**
 * "…" 메뉴 (design-v2 20.6): 판 안에서 그 줄 아래로 펼쳐지는 상자. 위·아래 화살표로 오가고 Esc로 닫는다.
 * 상품 화면인지는 지금 탭 주소로만 본다 (Q-EXT4).
 */
export function ItemMenu({ item, onClose }: Props) {
  const actions = useItemActions();
  const listRef = useRef<HTMLDivElement>(null);
  const href = window.location.href;
  const onProduct = currentPageIsProduct(href);
  const saved = item.coupangProduct;

  const entries: Entry[] = [];
  if (saved === null) {
    entries.push({
      label: "지금 보는 상품으로 저장",
      disabledReason: onProduct ? null : "쿠팡 상품 화면에서 누를 수 있습니다.",
      onSelect: () =>
        actions.setActive({ ingredientId: item.ingredientId, mode: "save" }),
    });
  } else {
    const sameProduct = onProduct && currentPageIsSavedProduct(href, saved.url);
    entries.push({
      label: "지금 보는 상품으로 바꾸기",
      disabledReason: !onProduct
        ? "쿠팡 상품 화면에서 누를 수 있습니다."
        : sameProduct
          ? "지금 보는 상품이 저장한 상품입니다."
          : null,
      onSelect: () =>
        actions.setActive({ ingredientId: item.ingredientId, mode: "save" }),
    });
  }
  entries.push({
    label: "쿠팡에서 검색",
    disabledReason: null,
    onSelect: () => {
      actions.setActive(null);
      actions.openSearch(item.ingredientId);
    },
  });
  if (saved !== null) {
    entries.push({
      label: "저장한 상품 지우기",
      disabledReason: null,
      danger: true,
      onSelect: () =>
        actions.setActive({ ingredientId: item.ingredientId, mode: "remove" }),
    });
  }

  // 열리면 첫 항목에 초점
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLButtonElement>("[role=menuitem]")
      ?.focus();
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ??
        [],
    );
    // 키를 누른 곳이 지금 초점이 있는 항목이다 (그림자 DOM 안이라 document.activeElement는 우리 요소를 가리킨다)
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = buttons[(index + step + buttons.length) % buttons.length];
      next?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation(); // 판 접기(Esc)까지 가지 않게: 열린 메뉴부터 하나씩 닫는다 (20.10)
      onClose();
    }
  }

  return (
    <div
      ref={listRef}
      className="menu"
      role="menu"
      aria-label={`${item.name} 상품 관리`}
      onKeyDown={onKeyDown}
    >
      {entries.map((entry) => (
        <button
          key={entry.label}
          type="button"
          role="menuitem"
          className={entry.danger ? "menu-item menu-item-danger" : "menu-item"}
          aria-disabled={entry.disabledReason !== null}
          onClick={() => {
            if (entry.disabledReason === null) entry.onSelect();
          }}
        >
          <span>{entry.label}</span>
          {entry.disabledReason === null ? null : (
            <span className="menu-item-reason">{entry.disabledReason}</span>
          )}
        </button>
      ))}
    </div>
  );
}
