import type { IngredientCategory } from "@/domain/ingredient";
import type {
  ShoppingCategoryView,
  ShoppingItemView,
} from "@/domain/shopping-list-view";
import { AtHomeItemCard } from "./at-home-item-card";
import { ItemGroup } from "./item-group";
import { ShoppingItemCard } from "./shopping-item-card";

interface ShoppingListBoardProps {
  categories: readonly ShoppingCategoryView[];
  isPast: boolean;
}

const CATEGORY_TITLES: Record<IngredientCategory, string> = {
  protein: "단백질",
  carb: "탄수화물",
  veg_seasoning: "채소·양념",
};

/**
 * 확정된 주의 장보기 목록 (docs/design.md 3.2, 3.5, 3.6, 3.7).
 *
 * - be가 준 묶음 순서(단백질 → 탄수화물 → 채소·양념)와 묶음 안 순서(일반 품목 → 재고 확인)를 그대로 쓴다.
 * - 체크한 품목(haveAtHome)은 살 목록에서 빠져 맨 아래 "집에 있음" 묶음에 살 목록 순서대로 모인다.
 * - 체크하지 않은 품목이 없는 묶음은 제목까지 숨긴다. 전 품목이 체크됐으면 "살 것이 없습니다".
 *
 * 체크박스는 체크 저장(F-07)이 붙기 전이라 모두 누를 수 없다.
 */
export function ShoppingListBoard({
  categories,
  isPast,
}: ShoppingListBoardProps) {
  const toBuy = categories
    .map((group) => ({
      category: group.category,
      items: group.items.filter((item) => !item.haveAtHome),
    }))
    .filter((group) => group.items.length > 0);
  const atHome: ShoppingItemView[] = categories.flatMap((group) =>
    group.items.filter((item) => item.haveAtHome),
  );
  const unchecked = toBuy.flatMap((group) => group.items);
  const buyCount = unchecked.filter((item) => item.kind === "quantity").length;
  const stockCount = unchecked.length - buyCount;
  // F-07에서 과거 주가 아닐 때 누를 수 있게 한다 (3.5, 3.7)
  const checkDisabled = true;

  return (
    <>
      <p className="mt-1 font-bold text-caption tabular-nums">
        살 것 {buyCount} · 재고 확인 {stockCount} · 집에 있음 {atHome.length}
      </p>
      <p className="mt-1 text-caption text-ink-muted">
        {isPast
          ? "지난 주의 목록은 보기 전용입니다. 집에 있음 체크를 바꿀 수 없습니다."
          : "집에 있는 품목은 체크하면 살 목록에서 빠집니다."}
      </p>
      {toBuy.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <h2 className="text-title">살 것이 없습니다</h2>
          <p className="text-body text-ink-muted">
            모든 품목을 집에 있음으로 표시했습니다.
          </p>
        </div>
      ) : (
        toBuy.map((group) => (
          <ItemGroup
            key={group.category}
            title={CATEGORY_TITLES[group.category]}
          >
            {group.items.map((item) => (
              <ShoppingItemCard
                key={item.ingredientId}
                item={item}
                checkDisabled={checkDisabled}
              />
            ))}
          </ItemGroup>
        ))
      )}
      {atHome.length > 0 && (
        <ItemGroup title={`집에 있음 ${atHome.length}`} muted>
          {atHome.map((item) => (
            <AtHomeItemCard
              key={item.ingredientId}
              item={item}
              checkDisabled={checkDisabled}
            />
          ))}
        </ItemGroup>
      )}
    </>
  );
}
