import type { Ref } from "react";
import type { ShoppingItemView } from "@/domain/shopping-list-view";
import { AlertLine } from "../(plan)/alert-line";
import type { PlanNotice } from "../(plan)/plan-notice";
import { HomeCheckbox } from "./home-checkbox";
import { formatPurchase } from "./shopping-format";

interface AtHomeItemCardProps {
  item: ShoppingItemView;
  checkDisabled: boolean;
  /** 해제 저장이 거절되거나 실패했을 때 이름 아래에 보일 문구 (3.5). 없으면 null */
  notice: PlanNotice | null;
  onCheckedChange: (checked: boolean) => void;
  checkboxRef?: Ref<HTMLInputElement>;
}

/**
 * "집에 있음" 묶음의 낮은 카드 (docs/design.md 3.5): 최소 높이 56 (위아래 12 + 첫 줄 32).
 * 체크된 체크박스 + 12 + 이름 + 8 + 살 양 또는 "재고 확인".
 * 쿠팡 버튼과 펼침 화살표는 없고 취소선도 긋지 않는다. 체크박스를 다시 누르면 해제된다.
 * 해제 저장이 실패하면 이름 아래에 알림 줄이 나오고 카드가 그만큼 높아진다.
 */
export function AtHomeItemCard({
  item,
  checkDisabled,
  notice,
  onCheckedChange,
  checkboxRef,
}: AtHomeItemCardProps) {
  return (
    <li className="rounded-card border border-line bg-surface px-4 py-3 text-body text-ink-muted">
      {/* 첫 줄은 높이 32. 이름이 줄을 바꾸거나 알림이 붙어도 체크박스와 살 양은 첫 줄 자리에 남는다 (3.5) */}
      <div className="flex items-start gap-3">
        <span className="flex h-8 items-center">
          <HomeCheckbox
            itemName={item.name}
            checked={item.haveAtHome}
            disabled={checkDisabled}
            onCheckedChange={onCheckedChange}
            ref={checkboxRef}
          />
        </span>
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <span className="min-w-0 flex-1 py-1">{item.name}</span>
          <span className="shrink-0 whitespace-nowrap py-1 tabular-nums">
            {item.kind === "quantity"
              ? formatPurchase(item.purchase, item.unit)
              : "재고 확인"}
          </span>
        </div>
      </div>
      {notice !== null && (
        // 이름과 같은 위치에서 시작한다 (체크박스 24 + 사이 12). 위는 카드 안 줄 사이 4
        <div className="mt-1 pl-9">
          <AlertLine tone={notice.tone}>{notice.text}</AlertLine>
        </div>
      )}
    </li>
  );
}
