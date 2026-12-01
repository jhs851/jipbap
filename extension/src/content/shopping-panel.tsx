import { type Ref, useEffect, useRef, useState } from "react";
import { cartTargetsOf } from "../cart-targets.ts";
import { CartAllButton } from "./cart-all-button.tsx";
import { CartConfirm } from "./cart-confirm.tsx";
import { CartProgress } from "./cart-progress.tsx";
import { CartResult } from "./cart-result.tsx";
import { cartEmptyReason } from "./cart-run-text.ts";
import {
  closeCartRun,
  openCart,
  startCartRun,
  stopCartRun,
} from "./cart-runner.ts";
import { ConnectPanelBody } from "./connect-panel-body.tsx";
import { type ActiveRow, ItemActionsContext } from "./item-actions-context.ts";
import { PanelHead } from "./panel-head.tsx";
import { PanelMessage } from "./panel-message.tsx";
import { PanelSkeleton } from "./panel-skeleton.tsx";
import { ResultNotice } from "./result-notice.tsx";
import { seoulWeekStart } from "./seoul-week-start.ts";
import {
  formatCounts,
  formatWeekLabel,
  formatWeekLine,
  formatWeekRange,
} from "./shopping-format.ts";
import { ShoppingListContent } from "./shopping-list-content.tsx";
import {
  type ShoppingSummary,
  summarizeShoppingList,
} from "./shopping-summary.ts";
import { StaleNotice } from "./stale-notice.tsx";
import { UnpairButton } from "./unpair-button.tsx";
import { useCartRun } from "./use-cart-run.ts";
import type { Connection } from "./use-connection.ts";
import type { Panel } from "./use-panel.ts";
import { WeekRow } from "./week-row.tsx";

type Props = {
  panel: Panel;
  connection: Connection;
  /** 앱과 연결이 안 됨: 머리 아래 연결 칸 (design-v3 35.3) */
  needsConnect: boolean;
  hidden: boolean;
  onCollapse: () => void;
  collapseRef?: Ref<HTMLButtonElement>;
};

function itemNameOf(summary: ShoppingSummary, ingredientId: number): string {
  for (const category of summary.categories) {
    const item = category.items.find((i) => i.ingredientId === ingredientId);
    if (item !== undefined) return item.name;
  }
  return "";
}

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
  connection,
  needsConnect,
  hidden,
  onCollapse,
  collapseRef,
}: Props) {
  const { view } = panel;
  const scrollRef = useRef<HTMLDivElement>(null);
  const [staleDismissed, setStaleDismissed] = useState(false);
  // 위로 올라간 내용이 있으면 고정 영역 아래 끝에 구분선 (design-v2 20.3 "고정 영역과 스크롤 영역의 경계")
  const [scrolled, setScrolled] = useState(false);
  // "…" 메뉴·저장 칸·지우기 확인은 판 전체에서 한 번에 하나 (20.6)
  const [activeRow, setActiveRow] = useState<ActiveRow | null>(null);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restoredOnce = useRef(false);
  // "모두 담기" (design-v2 20.13-3): 누르기 전 확인은 품목 목록 자리를 덮는다
  const cartRun = useCartRun();
  const [confirming, setConfirming] = useState(false);
  const cartBusy = cartRun !== null && cartRun.state !== "finished";
  const cartFinished = cartRun?.state === "finished";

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
  // 지난 주·확정된 식단 없음·목록을 못 읽음이면 단추가 없다 (20.13-3)
  const cartTargets =
    view.kind === "ready" &&
    view.data.view.list !== null &&
    view.data.view.period !== "past"
      ? cartTargetsOf(view.data.view.list, view.data.cartMarks)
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

  // 끝나면 담은 표시(✓ 담음)를 보이려고 목록을 다시 읽는다
  // biome-ignore lint/correctness/useExhaustiveDependencies: 끝나는 순간에만 다시 읽는다
  useEffect(() => {
    if (cartFinished) panel.reload();
  }, [cartFinished]);

  /** 다른 동작(품목 누르기, 주 넘기기)을 하면 결과 상자와 확인 상자는 닫힌다 (20.13-3) */
  function leaveCart() {
    setConfirming(false);
    if (cartFinished) closeCartRun();
  }

  async function startCart(weekStart: string) {
    const reply = await startCartRun(
      weekStart,
      cartTargets?.targets.map((target) => target.ingredientId) ?? [],
    );
    setConfirming(false);
    // 그사이 목록이 바뀌었다 (다른 탭에서 담음, 앱에서 체크 등): 다시 읽고 다시 누르게 한다
    if (reply.kind === "changed") panel.reload();
  }

  function onScroll() {
    setScrolled((scrollRef.current?.scrollTop ?? 0) > 0);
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
      onPointerDown={(event) => {
        // 열린 메뉴는 판 안의 바깥을 누르면 닫힌다 (20.6). 쿠팡 페이지의 누르기는 지켜보지 않는다.
        if (
          activeRow?.mode === "menu" &&
          !(event.target as Element).closest(".menu, .more-button")
        ) {
          setActiveRow(null);
        }
      }}
    >
      <PanelHead onCollapse={onCollapse} collapseRef={collapseRef} />
      {needsConnect && connection.state !== null ? (
        <ConnectPanelBody
          state={connection.state}
          hidden={hidden}
          onSubmit={connection.pair}
          onPaired={() => panel.showNotice({ kind: "paired" })}
          onCloseNotice={connection.closeNotice}
        />
      ) : (
        <>
          <WeekRow
            line={week.line}
            disabled={cartBusy}
            onPrevious={() => {
              leaveCart();
              panel.moveWeek(week.weekStart, -7);
            }}
            onNext={() => {
              leaveCart();
              panel.moveWeek(week.weekStart, 7);
            }}
          />
          {summary !== null ? (
            <p className="counts">{formatCounts(summary)}</p>
          ) : null}
          {cartRun !== null && cartBusy ? (
            <CartProgress run={cartRun} onStop={stopCartRun} />
          ) : cartRun !== null && cartFinished ? (
            <CartResult
              run={cartRun}
              canRetry={(cartTargets?.targets.length ?? 0) > 0}
              onOpenCart={openCart}
              onRetry={() => setConfirming(true)}
              onClose={leaveCart}
            />
          ) : cartTargets !== null ? (
            <CartAllButton
              count={cartTargets.targets.length}
              emptyReason={
                cartTargets.targets.length === 0
                  ? cartEmptyReason(cartTargets.excluded)
                  : null
              }
              onPress={() => setConfirming(true)}
            />
          ) : null}
          {view.kind === "ready" && view.stale && !staleDismissed ? (
            <StaleNotice
              onRetry={panel.reload}
              onDismiss={() => setStaleDismissed(true)}
            />
          ) : panel.notice !== null ? (
            <ResultNotice
              notice={panel.notice}
              onClose={panel.closeNotice}
              onSearch={(ingredientId) =>
                panel.openSearch(week.weekStart, ingredientId)
              }
            />
          ) : null}
          <div
            className={scrolled ? "scroll scroll-scrolled" : "scroll"}
            ref={scrollRef}
            onScroll={onScroll}
          >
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
            {confirming &&
            !cartBusy &&
            cartTargets !== null &&
            view.kind === "ready" ? (
              <CartConfirm
                targets={cartTargets}
                onCancel={() => setConfirming(false)}
                onStart={() => startCart(view.data.view.weekStart)}
              />
            ) : summary !== null && view.kind === "ready" ? (
              <ItemActionsContext.Provider
                value={{
                  weekStart: view.data.view.weekStart,
                  opened: view.data.opened,
                  cartMarks: view.data.cartMarks,
                  busy: cartBusy,
                  active: activeRow,
                  setActive: setActiveRow,
                  openItem: (ingredientId) => {
                    leaveCart();
                    panel.openItem(view.data.view.weekStart, ingredientId);
                  },
                  openSearch: (ingredientId) => {
                    leaveCart();
                    panel.openSearch(view.data.view.weekStart, ingredientId);
                  },
                  saveProduct: (ingredientId, unitAmount) =>
                    panel.saveProduct(
                      view.data.view.weekStart,
                      ingredientId,
                      itemNameOf(summary, ingredientId),
                      unitAmount,
                    ),
                  removeProduct: (ingredientId) =>
                    panel.removeProduct(
                      view.data.view.weekStart,
                      ingredientId,
                      itemNameOf(summary, ingredientId),
                    ),
                }}
              >
                <ShoppingListContent summary={summary} />
              </ItemActionsContext.Provider>
            ) : null}
            {connection.state?.connected === true && view.kind !== "loading" ? (
              <UnpairButton disabled={cartBusy} onUnpair={connection.unpair} />
            ) : null}
          </div>
        </>
      )}
    </aside>
  );
}
