import type { ShoppingItemView } from "@/domain/shopping-list-view";
import { HomeCheckbox } from "./home-checkbox";
import { formatPurchase } from "./shopping-format";

interface AtHomeItemCardProps {
  item: ShoppingItemView;
  checkDisabled: boolean;
}

/**
 * "집에 있음" 묶음의 낮은 카드 (docs/design.md 3.5): 높이 56. 체크된 체크박스 + 이름 + 살 양 또는 "재고 확인".
 * 쿠팡 버튼과 펼침 화살표는 없고 취소선도 긋지 않는다. 다시 누르면 해제된다 (F-07).
 */
export function AtHomeItemCard({ item, checkDisabled }: AtHomeItemCardProps) {
  return (
    <li className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-surface px-4 text-body text-ink-muted">
      <HomeCheckbox
        itemName={item.name}
        checked={item.haveAtHome}
        disabled={checkDisabled}
      />
      <span className="min-w-0 flex-1">{item.name}</span>
      <span className="shrink-0 whitespace-nowrap tabular-nums">
        {item.kind === "quantity"
          ? formatPurchase(item.purchase, item.unit)
          : "재고 확인"}
      </span>
    </li>
  );
}
