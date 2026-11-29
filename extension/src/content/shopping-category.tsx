import type { ShoppingCategoryView } from "../../../domain/shopping-list-view.ts";
import { CATEGORY_LABELS } from "./shopping-format.ts";
import { ShoppingItemRow } from "./shopping-item-row.tsx";

type Props = { category: ShoppingCategoryView };

/** 카테고리 묶음 (design-v2 20.3 6번). 체크하지 않은 품목만 받는다 */
export function ShoppingCategory({ category }: Props) {
  const label = CATEGORY_LABELS[category.category];
  return (
    <section aria-label={label}>
      <h3 className="category-title">{label}</h3>
      <ul className="items">
        {category.items.map((item) => (
          <ShoppingItemRow key={item.ingredientId} item={item} />
        ))}
      </ul>
    </section>
  );
}
