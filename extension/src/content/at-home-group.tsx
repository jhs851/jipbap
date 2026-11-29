import { useState } from "react";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { AtHomeRow } from "./at-home-row.tsx";
import { ChevronIcon } from "./icons/chevron-icon.tsx";

type Props = { items: readonly ShoppingItemView[] };

/** "집에 있음 {N}" 묶음 (design-v2 20.3 7번). 제목 줄 전체가 펴고 접는 단추이고 처음에는 접혀 있다 */
export function AtHomeGroup({ items }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label="집에 있음">
      <button
        type="button"
        className="home-toggle"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span>집에 있음 {items.length}</span>
        <ChevronIcon direction="down" size={16} />
      </button>
      {open ? (
        <ul className="items">
          {items.map((item) => (
            <AtHomeRow key={item.ingredientId} item={item} />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
