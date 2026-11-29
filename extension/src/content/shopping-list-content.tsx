import { AtHomeGroup } from "./at-home-group.tsx";
import { PanelMessage } from "./panel-message.tsx";
import { ShoppingCategory } from "./shopping-category.tsx";
import type { ShoppingSummary } from "./shopping-summary.ts";

type Props = { summary: ShoppingSummary };

/** 판 안에서 스크롤하는 부분 (design-v2 20.3 5~8번): 안내 줄, 구분선, 카테고리 묶음, 집에 있음 묶음 */
export function ShoppingListContent({ summary }: Props) {
  const nothingToBuy = summary.categories.length === 0;
  return (
    <>
      <p className="guide">
        품목을 누르면 쿠팡에서 엽니다. 장바구니 담기는 직접 누릅니다.
      </p>
      <hr className="divider" />
      {nothingToBuy ? (
        <PanelMessage
          title="살 것이 없습니다"
          body="모든 품목을 앱에서 집에 있음으로 표시했습니다."
        />
      ) : (
        summary.categories.map((category) => (
          <ShoppingCategory key={category.category} category={category} />
        ))
      )}
      {summary.homeItems.length > 0 ? (
        <AtHomeGroup items={summary.homeItems} />
      ) : null}
    </>
  );
}
