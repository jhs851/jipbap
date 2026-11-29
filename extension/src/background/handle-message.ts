/**
 * 서비스 워커가 메시지를 받는 곳 (docs/stack-v2.md 쿠팡 확장 절 E.3).
 *
 * - 콘텐츠 스크립트 메시지: 우리 확장이 쿠팡 탭에서 보낸 것만 받는다 (sender.id, sender.tab.url).
 * - 팝업 메시지: 우리 확장의 화면(탭이 없음, sender.url이 우리 확장 주소)에서 보낸 것만 받는다.
 * - 웹 페이지는 externally_connectable이 없으면 확장에 메시지를 보낼 수 없지만, 받는 쪽에서도 한 번 더 본다.
 * - 모양이 틀린 메시지는 무시한다 (null을 돌려준다).
 */
import {
  type ActiveTabStatus,
  type ContentMessage,
  type MountStatus,
  type PanelStateResult,
  type PanelUiState,
  parseContentMessage,
  parsePopupMessage,
  type ShoppingViewResult,
} from "../messages.ts";
import { loadShoppingView } from "./load-shopping-view.ts";
import {
  readCachedView,
  readPanelUi,
  writeCachedView,
  writePanelUi,
} from "./panel-store.ts";
import type { RequestApiDeps } from "./request-api.ts";
import { isCoupangUrl } from "./tab-status.ts";

export type MessageSender = {
  id?: string;
  url?: string;
  tab?: { id?: number; url?: string };
};

export type HandleMessageDeps = RequestApiDeps & {
  /** 우리 확장의 ID (browser.runtime.id). */
  extensionId: string;
  setTabMountStatus: (tabId: number, status: MountStatus) => Promise<void>;
  getActiveTabStatus: () => Promise<ActiveTabStatus>;
};

type Reply =
  | ShoppingViewResult
  | PanelStateResult
  | PanelUiState
  | ActiveTabStatus
  | { ok: true };

async function getShoppingView(
  weekStart: string | undefined,
  deps: HandleMessageDeps,
): Promise<ShoppingViewResult> {
  const result = await loadShoppingView(deps, weekStart);
  // 다음 화면의 첫 그림으로 쓴다 (design-v2 20.8 "기억한 값이 있음"). 실패는 기억하지 않는다.
  if (result.kind === "ready") await writeCachedView(weekStart ?? null, result);
  return result;
}

async function dispatchContent(
  message: ContentMessage,
  tabId: number,
  deps: HandleMessageDeps,
): Promise<Reply> {
  switch (message.type) {
    case "getShoppingView":
      return getShoppingView(message.weekStart, deps);
    case "getPanelState": {
      const ui = await readPanelUi();
      return { ui, cached: await readCachedView(ui.weekStart) };
    }
    case "setPanelState":
      return writePanelUi(message.patch);
    case "reportMount":
      await deps.setTabMountStatus(tabId, message.status);
      return { ok: true };
  }
}

export async function handleMessage(
  raw: unknown,
  sender: MessageSender,
  deps: HandleMessageDeps,
): Promise<Reply | null> {
  if (sender.id !== deps.extensionId) return null;

  if (sender.tab === undefined) {
    // 우리 확장의 화면(팝업)
    if (!sender.url?.startsWith(`chrome-extension://${deps.extensionId}/`)) {
      return null;
    }
    const message = parsePopupMessage(raw);
    return message === null ? null : deps.getActiveTabStatus();
  }

  const tabId = sender.tab.id;
  if (tabId === undefined || !isCoupangUrl(sender.tab.url)) return null;
  const message = parseContentMessage(raw);
  if (message === null) return null;
  return dispatchContent(message, tabId, deps);
}
