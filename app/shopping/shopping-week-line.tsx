import { Lock } from "lucide-react";
import type { ShoppingListView } from "@/domain/shopping-list-view";
import { formatWeekLabel, formatWeekRange } from "../(plan)/plan-format";

interface ShoppingWeekLineProps {
  view: ShoppingListView;
}

/**
 * 어느 주의 목록인지 (docs/design.md 3.2의 2번, 3.6, 3.7): `{주 라벨} · {날짜 범위} · 확정됨`.
 * 확정된 식단이 없으면 `확정됨`이 없다. 과거 주는 맨 앞에 자물쇠, 끝에 `· 보기 전용`.
 */
export function ShoppingWeekLine({ view }: ShoppingWeekLineProps) {
  const isPast = view.period === "past";
  const parts = [
    formatWeekLabel(view.weeksFromToday),
    formatWeekRange(view.weekStart, view.today),
    ...(view.list === null ? [] : ["확정됨"]),
    ...(isPast ? ["보기 전용"] : []),
  ];

  return (
    <p className="flex items-center gap-1 text-caption text-ink-muted tabular-nums">
      {isPast && <Lock aria-hidden="true" className="size-3.5 shrink-0" />}
      {parts.join(" · ")}
    </p>
  );
}
