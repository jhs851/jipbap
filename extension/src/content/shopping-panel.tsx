import { type Ref, useEffect, useRef, useState } from "react";
import { PanelHead } from "./panel-head.tsx";
import { PanelMessage } from "./panel-message.tsx";
import { PanelSkeleton } from "./panel-skeleton.tsx";
import { seoulWeekStart } from "./seoul-week-start.ts";
import {
  formatCounts,
  formatWeekLabel,
  formatWeekLine,
  formatWeekRange,
} from "./shopping-format.ts";
import { ShoppingListContent } from "./shopping-list-content.tsx";
import { summarizeShoppingList } from "./shopping-summary.ts";
import { StaleNotice } from "./stale-notice.tsx";
import type { Panel } from "./use-panel.ts";
import { WeekRow } from "./week-row.tsx";

type Props = {
  panel: Panel;
  hidden: boolean;
  onCollapse: () => void;
  collapseRef?: Ref<HTMLButtonElement>;
};

/** 읽기 전에 주 줄에 보일 주 (design-v2 20.8: 날짜는 오늘로 계산한 주) */
function weekWhileLoading(panel: Panel): { weekStart: string; line: string } {
  const thisWeek = seoulWeekStart(new Date());
  const weekStart = panel.ui.weekStart ?? thisWeek;
  const weeks = Math.round(
    (Date.parse(weekStart) - Date.parse(thisWeek)) / (7 * 86_400_000),
  );
  return {
    weekStart,
    line: `${formatWeekLabel(weeks)} · ${formatWeekRange(weekStart, thisWeek)}`,
  };
}

/**
 * 펼친 판 (design-v2 20.2·20.3). 1~4번(머리, 주 줄, 개수 줄, 결과 알림)은 위에 고정, 5번부터 판 안에서 스크롤한다.
 * 접혀 있을 때도 DOM에 두고 `inert`로 숨긴다 (밀려 들어가는 움직임을 위해. 접힌 판에는 초점이 가지 않는다).
 */
export function ShoppingPanel({
  panel,
  hidden,
  onCollapse,
  collapseRef,
}: Props) {
  const { view } = panel;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [staleDismissed, setStaleDismissed] = useState(false);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoredOnce = useRef(false);

  const week =
    view.kind === "ready"
      ? {
          weekStart: view.data.view.weekStart,
          line: formatWeekLine(view.data.view),
        }
      : weekWhileLoading(panel);
  const summary =
    view.kind === "ready" && view.data.view.list !== null
      ? summarizeShoppingList(view.data.view.list)
      : null;

  // 쿠팡 안에서 화면을 옮겨 다시 붙었을 때 보던 스크롤 위치로 (20.2). 처음 그린 목록에서 한 번만.
  useEffect(() => {
    if (
      restoredOnce.current ||
      summary === null ||
      panel.restoreScrollTop === null
    )
      return;
    restoredOnce.current = true;
    if (scrollRef.current !== null)
      scrollRef.current.scrollTop = panel.restoreScrollTop;
  });

  useEffect(() => {
    if (view.kind === "ready" && !view.stale) setStaleDismissed(false);
  }, [view]);

  function onScroll() {
    if (scrollTimer.current !== null) clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      if (scrollRef.current !== null)
        panel.saveScrollTop(scrollRef.current.scrollTop);
    }, 300);
  }

  return (
    <aside
      className={hidden ? "panel panel-hidden" : "panel"}
      aria-label="집밥 장보기 목록"
      inert={hidden}
      onKeyDown={(event) => {
        if (event.key === "Escape") onCollapse();
      }}
    >
      <PanelHead onCollapse={onCollapse} collapseRef={collapseRef} />
      <WeekRow
        line={week.line}
        onPrevious={() => panel.moveWeek(week.weekStart, -7)}
        onNext={() => panel.moveWeek(week.weekStart, 7)}
      />
      {summary !== null ? (
        <p className="counts">{formatCounts(summary)}</p>
      ) : null}
      {view.kind === "ready" && view.stale && !staleDismissed ? (
        <StaleNotice
          onRetry={panel.reload}
          onDismiss={() => setStaleDismissed(true)}
        />
      ) : null}
      <div className="scroll" ref={scrollRef} onScroll={onScroll}>
        {view.kind === "loading" ? (
          <>
            <p className="guide">
              품목을 누르면 쿠팡에서 엽니다. 장바구니 담기는 직접 누릅니다.
            </p>
            <PanelSkeleton />
          </>
        ) : null}
        {view.kind === "unexpected" ? (
          <PanelMessage
            role="alert"
            title="목록을 불러오지 못했습니다"
            body="잠시 뒤 다시 시도해 주세요. 계속 안 되면 앱의 장보기 탭에서 쿠팡 링크를 써 주세요."
            action={{ label: "다시 시도", onPress: panel.reload }}
          />
        ) : null}
        {view.kind === "ready" && summary === null ? (
          <PanelMessage
            title="이 주에는 확정한 식단이 없습니다"
            body="앱에서 식단을 확정하면 장보기 목록이 만들어집니다."
          />
        ) : null}
        {summary !== null ? <ShoppingListContent summary={summary} /> : null}
      </div>
    </aside>
  );
}
