/**
 * 끼워 넣은 목록의 상태 (design-v2 20.2·20.3·20.8, F2-28 2·4·7·8번).
 *
 * - 붙으면 서비스 워커에서 펼침·보던 주·스크롤과 그 주의 마지막 장보기를 받아 바로 그리고, 뒤에서 다시 읽는다.
 * - 다시 읽기: 탭이 다시 보일 때(`visibilitychange`), "다시 시도", 주 넘기기.
 * - 다시 읽기가 실패했는데 보이던 목록이 있으면 목록을 두고 "새로 불러오지 못했습니다" 알림 (20.8).
 * - 늦게 온 응답이 새 응답을 덮지 않게 마지막 읽기만 반영한다.
 * - 펼침은 창 폭이 `ext.minWidth` 이상일 때만 (20.2). 좁아지면 접는다.
 */

import { useEffect, useRef, useState } from "react";
import { browser } from "wxt/browser";
import { addDays } from "../../../domain/date.ts";
import {
  INITIAL_PANEL_UI_STATE,
  isTabMessage,
  type PanelUiState,
  type ShoppingViewReady,
} from "../messages.ts";
import { canExpand } from "./layout.ts";
import { asPanelStateResult, asShoppingViewResult } from "./panel-replies.ts";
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
};

export function usePanel(): Panel {
  const [ui, setUi] = useState<PanelUiState>(INITIAL_PANEL_UI_STATE);
  const [view, setView] = useState<PanelView>({ kind: "loading" });
  const [readCount, setReadCount] = useState(0);
  const [restored, setRestored] = useState<number | null>(null);
  const started = useRef(false);
  const latestRead = useRef(0);
  const width = useWindowWidth();
  const tooNarrow = !canExpand(width);

  function patchUi(patch: Partial<PanelUiState>) {
    setUi((current) => ({ ...current, ...patch }));
    sendToBackground({ type: "setPanelState", patch });
  }

  // 붙은 직후: 기억한 상태와 목록
  useEffect(() => {
    let current = true;
    sendToBackground({ type: "getPanelState" }).then((reply) => {
      if (!current) return;
      const state = asPanelStateResult(reply);
      if (state !== null) {
        setUi(state.ui);
        setRestored(state.ui.scrollTop);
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
    const readId = latestRead.current + 1;
    latestRead.current = readId;
    const weekStart = ui.weekStart ?? undefined;
    sendToBackground({ type: "getShoppingView", weekStart }).then((reply) => {
      if (latestRead.current !== readId) return;
      const result = asShoppingViewResult(reply);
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
      if (!isTabMessage(message)) return;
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
  };
}
