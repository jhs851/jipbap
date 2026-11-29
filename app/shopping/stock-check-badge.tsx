/** 상시 재고 품목의 "재고 확인" 표시 (docs/design.md 3.3): 알약 모양, 테두리 1px line-strong, micro ink */
export function StockCheckBadge() {
  return (
    <span className="shrink-0 rounded-full border border-line-strong px-2 py-1 text-ink text-micro">
      재고 확인
    </span>
  );
}
