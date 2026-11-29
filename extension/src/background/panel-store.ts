/**
 * 서비스 워커가 기억하는 값 (docs/stack-v2.md 쿠팡 확장 절 E.3 "서비스 워커가 잠들 때", design-v2 20.2·20.8).
 *
 * 서비스 워커는 30초쯤 쉬면 잠들어 변수가 사라진다. 그래서 `storage.session`(메모리에만, Chrome을 끄면 지워짐)에 둔다.
 * 콘텐츠 스크립트는 이 저장소를 직접 읽지 않는다 (기본 접근 수준 그대로). 메시지로만 받는다.
 */
import { browser } from "wxt/browser";
import {
  INITIAL_PANEL_UI_STATE,
  type MountStatus,
  type PanelUiState,
  type ShoppingViewReady,
} from "../messages.ts";

const UI_KEY = "panelUi";
/** 주를 고르지 않았을 때(Q51)의 마지막 장보기 */
export const DEFAULT_VIEW_KEY = "default";

function viewKey(weekStart: string | null): string {
  return `view:${weekStart ?? DEFAULT_VIEW_KEY}`;
}

function tabKey(tabId: number): string {
  return `tab:${tabId}`;
}

export async function readPanelUi(): Promise<PanelUiState> {
  const stored = await browser.storage.session.get(UI_KEY);
  const value = stored[UI_KEY] as Partial<PanelUiState> | undefined;
  return { ...INITIAL_PANEL_UI_STATE, ...value };
}

export async function writePanelUi(
  patch: Partial<PanelUiState>,
): Promise<PanelUiState> {
  const next = { ...(await readPanelUi()), ...patch };
  await browser.storage.session.set({ [UI_KEY]: next });
  return next;
}

export async function readCachedView(
  weekStart: string | null,
): Promise<ShoppingViewReady | null> {
  const key = viewKey(weekStart);
  const stored = await browser.storage.session.get(key);
  return (stored[key] as ShoppingViewReady | undefined) ?? null;
}

export async function writeCachedView(
  weekStart: string | null,
  view: ShoppingViewReady,
): Promise<void> {
  await browser.storage.session.set({ [viewKey(weekStart)]: view });
}

export async function readTabStatus(
  tabId: number,
): Promise<MountStatus | null> {
  const key = tabKey(tabId);
  const stored = await browser.storage.session.get(key);
  return (stored[key] as MountStatus | undefined) ?? null;
}

export async function writeTabStatus(
  tabId: number,
  status: MountStatus | null,
): Promise<void> {
  if (status === null) {
    await browser.storage.session.remove(tabKey(tabId));
  } else {
    await browser.storage.session.set({ [tabKey(tabId)]: status });
  }
}
