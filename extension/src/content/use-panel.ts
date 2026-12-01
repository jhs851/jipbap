/**
 * 끼워 넣은 목록의 상태 (design-v2 20.2·20.3·20.8, F2-28 2·4·7·8번).
 *
 * - 붙으면 서비스 워커에서 펼침·보던 주·스크롤과 그 주의 마지막 장보기를 받아 바로 그리고, 뒤에서 다시 읽는다.
 * - 다시 읽기: 탭이 다시 보일 때(`visibilitychange`), "다시 시도", 주 넘기기.
 * - 다시 읽기가 실패했는데 보이던 목록이 있으면 목록을 두고 "새로 불러오지 못했습니다" 알림 (20.8).
 * - 늦게 온 응답이 새 응답을 덮지 않게 마지막 읽기만 반영한다.
 * - 펼침은 창 폭이 `ext.minWidth` 이상일 때만 (20.2). 좁아지면 접는다.
 * - 품목을 누르면 서비스 워커가 그 탭을 쿠팡으로 옮긴다 (F2-29). 창이 `ext.wideWidth`보다 좁으면 옮긴 화면에서 접혀 있다 (20.2).
 * - 결과 알림(20.7)은 서비스 워커가 기억한 하나를 받는다.
 * - (v3) 앱과 연결됐을 때만 읽는다 (design-v3 35.3). 연결이 안 됨 → 됨으로 바뀌면 "처음 읽는 중"부터 다시 읽는다.
 *   읽기가 "연결 끝남"을 받으면 onSignedOut으로 알린다 (보이던 목록은 그대로 두고, 판이 연결 칸으로 바꾼다).
 */

import { useEffect, useRef, useState } from "react";
import { browser } from "wxt/browser";
import { addDays } from "../../../domain/date.ts";
import {
  INITIAL_PANEL_UI_STATE,
  isTabMessage,
  type PanelUiState,
  type RemoveProductResult,
  type ResultNotice,
  type SaveProductResult,
  type ShoppingViewReady,
} from "../messages.ts";
import { fillQuantity } from "./fill-quantity.ts";
import { canExpand, WIDE_WIDTH } from "./layout.ts";
import {
  asNoticeReply,
  asOpenItemResult,
  asPanelStateResult,
  asPendingFillReply,
  asRemoveProductResult,
  asSaveProductResult,
  asShoppingViewResult,
} from "./panel-replies.ts";
import { sendToBackground } from "./send-to-background.ts";
import { useWindowWidth } from "./use-window-width.ts";

export type PanelView =
  | { kind: "loading" }
  /** stale: 다시 읽기가 실패해 마지막으로 불러온 목록을 보이는 중 */
  | { kind: "ready"; data: ShoppingViewReady; stale: boolean }
  | { kind: "unexpected" };

export type Panel = {
  view: PanelView;
  ui: PanelUiState;
  /** 창이 좁아 펼칠 수 없다 */
  tooNarrow: boolean;
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  /** 주 넘기기 (+7 / -7일). 읽기 전이면 오늘로 계산한 주를 기준으로 한다. */
  moveWeek: (fromWeekStart: string, days: 7 | -7) => void;
  reload: () => void;
  saveScrollTop: (scrollTop: number) => void;
  /** 붙은 뒤 처음 그린 목록에서 한 번만 되돌릴 스크롤 위치 */
  restoreScrollTop: number | null;
  /** 결과 알림 (20.7). 없으면 null */
  notice: ResultNotice | null;
  closeNotice: () => void;
  /** 품목을 눌러 쿠팡을 연다 (F2-29) */
  openItem: (weekStart: string, ingredientId: number) => void;
  /** 저장한 상품이 있어도 쿠팡 검색을 연다 ("…" > 쿠팡에서 검색) */
  openSearch: (weekStart: string, ingredientId: number) => void;
  /** 지금 탭의 상품을 저장 (F2-38). 성공하면 결과 알림을 보이고 목록을 다시 읽는다 */
  saveProduct: (
    weekStart: string,
    ingredientId: number,
    itemName: string,
    unitAmount: number | null,
  ) => Promise<SaveProductResult>;
  removeProduct: (
    weekStart: string,
    ingredientId: number,
    itemName: string,
  ) => Promise<RemoveProductResult>;
  /** 결과 알림 자리에 알림을 둔다 (판에서 연결함, design-v3 35.3) */
  showNotice: (notice: ResultNotice) => void;
};

type UsePanelOptions = {
  /** 앱과 연결됐는가 (모르면 null). true일 때만 읽는다 */
  connected: boolean | null;
  /** 읽기가 연결 끝남(401·403 auto_cart_disabled)을 받았다 */
  onSignedOut: () => void;
};

export function usePanel({ connected, onSignedOut }: UsePanelOptions): Panel {
  const [ui, setUi] = useState<PanelUiState>(INITIAL_PANEL_UI_STATE);
  const [view, setView] = useState<PanelView>({ kind: "loading" });
  const [readCount, setReadCount] = useState(0);
  const [restored, setRestored] = useState<number | null>(null);
  const [notice, setNotice] = useState<ResultNotice | null>(null);
  const started = useRef(false);
  const changedBeforeStart = useRef<Partial<PanelUiState>>({});
  const latestRead = useRef(0);
  const connectedRef = useRef(connected);
  connectedRef.current = connected;
  /** 연결을 몰라 건너뛴 읽기가 있다 */
  const skippedRead = useRef(false);
  const previousConnected = useRef(connected);
  const width = useWindowWidth();
  const tooNarrow = !canExpand(width);

  /**
   * 이 탭에 채울 일이 있으면 한 번 받아 수량 칸을 채운다 (F2-39, Q-EXT3). 목록이 붙은 직후 한 번만 부른다.
   * 결과 알림은 서비스 워커가 만들어 준다.
   */
  function runPendingFill() {
    sendToBackground({ type: "takePendingFill" }).then(async (reply) => {
      const pending = asPendingFillReply(reply);
      if (pending.kind === "notice") setNotice(pending.notice);
      if (pending.kind !== "fill") return;
      const result = await fillQuantity(pending.quantity, {
        timeoutMs: 5_000,
        settleMs: 300,
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      });
      const reported = await sendToBackground({ type: "reportFill", result });
      const notice = asNoticeReply(reported);
      if (notice !== null) setNotice(notice);
    });
  }

  /** 품목 열기·검색 열기. 창이 ext.wideWidth보다 좁으면 옮긴 화면에서 접혀 있게 한다 (20.2) */
  function open(message: {
    type: "openItem" | "openSearch";
    weekStart: string;
    ingredientId: number;
  }) {
    const collapse = window.innerWidth < WIDE_WIDTH;
    setNotice(null);
    sendToBackground({ ...message, collapse }).then((reply) => {
      const result = asOpenItemResult(reply);
      if (result.kind === "not_coupang") setNotice(result.notice);
      // 기억한 장보기에 품목이 없거나 답이 없으면 목록을 다시 읽는다 (다시 누르면 열린다)
      if (result.kind === "unknown_item") setReadCount((n) => n + 1);
    });
  }

  function patchUi(patch: Partial<PanelUiState>) {
    // 기억한 상태를 받기 전에 바꾼 것(예: 붙자마자 손잡이를 누름)은 받은 상태 위에 다시 얹는다
    if (!started.current) Object.assign(changedBeforeStart.current, patch);
    setUi((current) => ({ ...current, ...patch }));
    sendToBackground({ type: "setPanelState", patch });
  }

  // 붙은 직후: 기억한 상태와 목록, 그리고 채울 일 (한 번만)
  // biome-ignore lint/correctness/useExhaustiveDependencies: 붙은 직후 한 번만 돈다. runPendingFill은 상태 setter만 쓴다
  useEffect(() => {
    let current = true;
    sendToBackground({ type: "getPanelState" }).then((reply) => {
      if (!current) return;
      const state = asPanelStateResult(reply);
      if (state !== null) {
        setUi({ ...state.ui, ...changedBeforeStart.current });
        setRestored(state.ui.scrollTop);
        setNotice(state.notice);
        runPendingFill();
        if (state.cached !== null) {
          setView({ kind: "ready", data: state.cached, stale: false });
        }
      }
      started.current = true;
      setReadCount((n) => n + 1);
    });
    return () => {
      current = false;
    };
  }, []);

  // 읽기. readCount가 바뀔 때마다 (0은 기억한 상태를 받기 전이라 읽지 않는다).
  // biome-ignore lint/correctness/useExhaustiveDependencies: readCount는 다시 읽기의 계기다. 주는 그때의 ui.weekStart를 쓴다
  useEffect(() => {
    if (!started.current) return;
    if (connectedRef.current !== true) {
      skippedRead.current = true;
      return;
    }
    skippedRead.current = false;
    const readId = latestRead.current + 1;
    latestRead.current = readId;
    const weekStart = ui.weekStart ?? undefined;
    sendToBackground({ type: "getShoppingView", weekStart }).then((reply) => {
      if (latestRead.current !== readId) return;
      const result = asShoppingViewResult(reply);
      if (result.kind === "signed-out") {
        onSignedOut();
        return;
      }
      setView((before) => {
        if (result.kind === "ready") {
          return { kind: "ready", data: result, stale: false };
        }
        return before.kind === "ready"
          ? { ...before, stale: true }
          : { kind: "unexpected" };
      });
    });
  }, [readCount]);

  // 연결이 바뀜 (design-v3 35.3·35.4): 안 됨 → 됨이면 처음 읽는 중부터, 모르던 사이 건너뛴 읽기는 지금
  // biome-ignore lint/correctness/useExhaustiveDependencies: 연결이 바뀌는 순간에만
  useEffect(() => {
    const before = previousConnected.current;
    previousConnected.current = connected;
    if (connected !== true) return;
    if (before === false) {
      setView({ kind: "loading" });
      setReadCount((n) => n + 1);
    } else if (skippedRead.current) {
      setReadCount((n) => n + 1);
    }
  }, [connected]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") setReadCount((n) => n + 1);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  // 도구 막대 아이콘 (서비스 워커가 알려 준다)
  useEffect(() => {
    const onMessage = (message: unknown) => {
      if (!isTabMessage(message) || message.type !== "toggleExpanded") return;
      // 좁은 창에서는 펼치지 않는다 (20.2). 기억한 값도 바꾸지 않아, 창을 넓혔을 때 저절로 펼쳐지지 않게 한다.
      if (!canExpand(window.innerWidth)) return;
      setUi((current) => {
        const expanded = !current.expanded;
        sendToBackground({ type: "setPanelState", patch: { expanded } });
        return { ...current, expanded };
      });
    };
    browser.runtime.onMessage.addListener(onMessage);
    return () => browser.runtime.onMessage.removeListener(onMessage);
  }, []);

  // 펼친 채 창이 좁아지면 접는다 (20.2)
  // biome-ignore lint/correctness/useExhaustiveDependencies: 좁아지는 순간에만 접는다
  useEffect(() => {
    if (tooNarrow && ui.expanded) patchUi({ expanded: false });
  }, [tooNarrow]);

  return {
    view,
    ui,
    tooNarrow,
    expanded: ui.expanded && !tooNarrow,
    setExpanded: (expanded) => patchUi({ expanded }),
    moveWeek: (fromWeekStart, days) => {
      const weekStart = addDays(fromWeekStart, days);
      patchUi({ weekStart, scrollTop: 0 });
      setView({ kind: "loading" });
      setReadCount((n) => n + 1);
    },
    reload: () => {
      setView((before) =>
        before.kind === "unexpected" ? { kind: "loading" } : before,
      );
      setReadCount((n) => n + 1);
    },
    saveScrollTop: (scrollTop) =>
      sendToBackground({ type: "setPanelState", patch: { scrollTop } }),
    restoreScrollTop: restored,
    notice,
    closeNotice: () => {
      setNotice(null);
      sendToBackground({ type: "closeNotice" });
    },
    openItem: (weekStart, ingredientId) =>
      open({ type: "openItem", weekStart, ingredientId }),
    openSearch: (weekStart, ingredientId) =>
      open({ type: "openSearch", weekStart, ingredientId }),
    saveProduct: async (weekStart, ingredientId, itemName, unitAmount) => {
      const result = asSaveProductResult(
        await sendToBackground({
          type: "saveProduct",
          weekStart,
          ingredientId,
          unitAmount,
        }),
      );
      if (result.kind === "saved") {
        setNotice({ kind: "product_saved", itemName });
        setReadCount((n) => n + 1);
      }
      return result;
    },
    removeProduct: async (weekStart, ingredientId, itemName) => {
      const result = asRemoveProductResult(
        await sendToBackground({
          type: "removeProduct",
          weekStart,
          ingredientId,
        }),
      );
      if (result.kind === "removed") {
        setNotice({ kind: "product_removed", itemName });
        setReadCount((n) => n + 1);
      }
      return result;
    },
    showNotice: setNotice,
  };
}
