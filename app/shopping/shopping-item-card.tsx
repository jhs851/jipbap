import { ChevronDown, ChevronUp } from "lucide-react";
import type { Ref } from "react";
import type { ShoppingItemView } from "@/domain/shopping-list-view";
import { AlertLine } from "../(plan)/alert-line";
import type { PlanNotice } from "../(plan)/plan-notice";
import { CoupangLink } from "./coupang-link";
import { HomeCheckbox } from "./home-checkbox";
import { NeededLine } from "./needed-line";
import {
  formatAmount,
  formatPurchase,
  formatUsage,
  hasNeededLine,
} from "./shopping-format";
import { StockCheckBadge } from "./stock-check-badge";

interface ShoppingItemCardProps {
  item: ShoppingItemView;
  checkDisabled: boolean;
  /** 체크 저장이 거절되거나 실패했을 때 쿠팡 버튼 위에 보일 문구 (3.5). 없으면 null */
  notice: PlanNotice | null;
  onCheckedChange: (checked: boolean) => void;
  checkboxRef?: Ref<HTMLInputElement>;
  /** 오늘 이 주에서 쿠팡 버튼을 누른 품목인지 ("열어봄", 3.4) */
  coupangOpened: boolean;
  onCoupangOpen: () => void;
}

/**
 * 살 목록의 품목 카드 (docs/design.md 3.3). 품목마다 카드 한 장이고 쿠팡 버튼은 카드 폭 전체를 쓴다 (V2).
 *
 * 첫 줄: 체크박스 → 이름 → 살 양(또는 "재고 확인")과 펼침 화살표. 이름부터 화살표까지가 합산 내역을
 * 펼치는 네이티브 펼치기 요소다. 필요량 줄도 그 안에 있어 항상 보이고, 합산 내역만 펼쳤을 때 보인다.
 * 내역이 0줄인 품목(식단에 쓰이지 않은 상시 재고)은 펼칠 수 없고 화살표가 없다.
 * 체크 저장이 실패하면 카드 안, 쿠팡 버튼 위에 알림 줄이 나온다 (3.5).
 */
export function ShoppingItemCard({
  item,
  checkDisabled,
  notice,
  onCheckedChange,
  checkboxRef,
  coupangOpened,
  onCoupangOpen,
}: ShoppingItemCardProps) {
  const amount =
    item.kind === "quantity" ? (
      <span className="shrink-0 whitespace-nowrap text-heading tabular-nums">
        {formatPurchase(item.purchase, item.unit)}
      </span>
    ) : (
      <StockCheckBadge />
    );
  const neededLine = item.kind === "quantity" &&
    hasNeededLine(item.neededAmount, item.purchase) && (
      <NeededLine
        needed={formatAmount(item.neededAmount, item.unit)}
        purchase={formatPurchase(item.purchase, item.unit)}
      />
    );
  const firstLine = "flex min-h-8 items-center justify-between gap-2";
  const name = <span className="min-w-0 text-heading">{item.name}</span>;

  return (
    <li className="rounded-card border border-line bg-surface px-4 py-3">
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
        {item.usages.length === 0 ? (
          <div className="min-w-0 flex-1">
            <div className={firstLine}>
              {name}
              {amount}
            </div>
            {neededLine}
          </div>
        ) : (
          <details className="group min-w-0 flex-1">
            <summary className="pressable cursor-pointer list-none rounded-control [&::-webkit-details-marker]:hidden">
              <span className={firstLine}>
                {name}
                <span className="flex items-center gap-2">
                  {amount}
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 shrink-0 group-open:hidden"
                  />
                  <ChevronUp
                    aria-hidden="true"
                    className="hidden size-4 shrink-0 group-open:block"
                  />
                </span>
              </span>
              {neededLine}
            </summary>
            <ul className="mt-1 flex flex-col gap-1 text-caption text-ink-muted tabular-nums">
              {item.usages.map((usage) => (
                <li key={`${usage.date}-${usage.slot}`}>
                  {formatUsage(usage, item.unit)}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      {notice !== null && (
        <div className="mt-1">
          <AlertLine tone={notice.tone}>{notice.text}</AlertLine>
        </div>
      )}
      <CoupangLink
        itemName={item.name}
        href={item.coupangUrl}
        opened={coupangOpened}
        onOpen={onCoupangOpen}
      />
    </li>
  );
}
