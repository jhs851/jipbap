/**
 * 서비스 워커가 메시지를 받는 곳 (docs/stack-v2.md 쿠팡 확장 절 E.3).
 *
 * - 콘텐츠 스크립트 메시지: 우리 확장이 쿠팡 탭에서 보낸 것만 받는다 (sender.id, sender.tab.url).
 * - 팝업 메시지: 우리 확장의 화면(탭이 없음, sender.url이 우리 확장 주소)에서 보낸 것만 받는다.
 * - 웹 페이지는 externally_connectable이 없으면 확장에 메시지를 보낼 수 없지만, 받는 쪽에서도 한 번 더 본다.
 * - 모양이 틀린 메시지는 무시한다 (null을 돌려준다).
 */
import { normalizeCoupangProductUrl } from "../../../domain/coupang-product.ts";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import { isProductPage } from "../coupang-pages.ts";
import {
  type ActiveTabReply,
  type CartRunReply,
  type ConnectionMessage,
  type ConnectionState,
  type ContentMessage,
  type FillResult,
  type MountStatus,
  type OpenItemResult,
  type PairReply,
  type PanelStateResult,
  type PanelUiState,
  type PendingFillReply,
  parseContentMessage,
  parsePopupMessage,
  type RemoveProductResult,
  type ResultNotice,
  type SaveProductResult,
  type ShoppingViewReady,
  type ShoppingViewResult,
  type StartCartRunReply,
} from "../messages.ts";
import {
  beginBundleSelect,
  beginCartClick,
  closeCartRun,
  continueCartRun,
  getCartRun,
  openCart,
  reportCartStep,
  startCartRun,
  stopCartRun,
  takeCartStep,
} from "./cart-run.ts";
import { readCartMarks } from "./cart-store.ts";
import {
  closeConnectionNotice,
  connect,
  disconnect,
  readConnection,
} from "./connection.ts";
import { removeCoupangProduct, saveCoupangProduct } from "./coupang-product.ts";
import { loadShoppingView } from "./load-shopping-view.ts";
import {
  markOpened,
  readCachedView,
  readFillInProgress,
  readOpened,
  readPanelUi,
  readWeekView,
  takeNoticeForMount,
  takePendingFill,
  writeCachedView,
  writeFillInProgress,
  writeNotice,
  writePanelUi,
  writePendingFill,
  writeWeekView,
} from "./panel-store.ts";
import type { RequestApiDeps } from "./request-api.ts";
import { isCoupangTabUrl, isCoupangUrl } from "./tab-status.ts";

export type MessageSender = {
  id?: string;
  url?: string;
  tab?: { id?: number; url?: string };
};

export type HandleMessageDeps = RequestApiDeps & {
  /** 우리 확장의 ID (browser.runtime.id). */
  extensionId: string;
  setTabMountStatus: (tabId: number, status: MountStatus) => Promise<void>;
  getActiveTabStatus: () => Promise<ActiveTabReply>;
  /** 그 탭을 주소로 옮긴다 (새 탭을 열지 않는다, design-v2 20.4) */
  navigateTab: (tabId: number, url: string) => Promise<void>;
  now: () => number;
  /** 0 이상 1 미만 ("모두 담기"의 품목 사이 간격, src/cart-timing.ts) */
  random: () => number;
};

/** 품목을 누른 뒤 이 시간 안에 새 화면이 채울 일을 받아 가지 않으면 "채우지 못했습니다" (20.7) */
export const PENDING_FILL_TIMEOUT_MS = 30_000;

/** 메시지를 보낸 쿠팡 탭 */
type SenderTab = { id: number; url: string };

type Reply =
  | ShoppingViewResult
  | PanelStateResult
  | PanelUiState
  | ActiveTabReply
  | OpenItemResult
  | SaveProductResult
  | RemoveProductResult
  | PendingFillReply
  | CartRunReply
  | StartCartRunReply
  | ConnectionState
  | PairReply
  | { notice: ResultNotice | null }
  | { ok: true };

/** 열어봄·담은 기록은 기억한 값에 두지 않고 답할 때마다 채운다 (다른 탭에서 연 것도 보이게) */
async function withOpened(view: ShoppingViewReady): Promise<ShoppingViewReady> {
  const { today, weekStart } = view.view;
  return {
    ...view,
    opened: await readOpened(today, weekStart),
    cartMarks: await readCartMarks(today, weekStart),
  };
}

async function getShoppingView(
  weekStart: string | undefined,
  deps: HandleMessageDeps,
): Promise<ShoppingViewResult> {
  // 앱과 연결이 안 됐으면 서버를 부르지 않는다 (design-v3 35.3)
  // (auth가 없는 deps는 토큰 이전의 단위 테스트다)
  if (deps.auth !== undefined && (await deps.auth.readToken()) === null) {
    return { kind: "signed-out" };
  }
  const result = await loadShoppingView(deps, weekStart);
  if (result.kind !== "ready") return result;
  // 다음 화면의 첫 그림(design-v2 20.8 "기억한 값이 있음")과 품목 열기에 쓴다. 실패는 기억하지 않는다.
  await writeCachedView(weekStart ?? null, result);
  await writeWeekView(result);
  return withOpened(result);
}

function findItem(
  view: ShoppingViewReady,
  ingredientId: number,
): ShoppingItemView | null {
  const items = view.view.list?.categories.flatMap((c) => c.items) ?? [];
  return items.find((item) => item.ingredientId === ingredientId) ?? null;
}

async function openItem(
  message: Extract<ContentMessage, { type: "openItem" | "openSearch" }>,
  tabId: number,
  deps: HandleMessageDeps,
): Promise<OpenItemResult> {
  const view = await readWeekView(message.weekStart);
  const item = view === null ? null : findItem(view, message.ingredientId);
  if (view === null || item === null) return { kind: "unknown_item" };

  // 저장한 상품이 있으면 그 상품 화면(F2-39), 없거나 "…" > 쿠팡에서 검색이면 쿠팡 검색(F2-29)
  const product = message.type === "openItem" ? item.coupangProduct : null;
  const url = product?.url ?? item.coupangUrl;
  if (!isCoupangUrl(url) || (product !== null && !isProductPage(url))) {
    const notice = { kind: "not_coupang", itemName: item.name } as const;
    await writeNotice(notice);
    return { kind: "not_coupang", notice };
  }
  // 다른 품목을 누르면 앞의 결과 알림과 채울 일은 사라진다 (20.7)
  await writeNotice(null);
  await writePendingFill(null);
  // 채울 일: 저장한 상품이 있는 일반 품목만 (상시 재고는 상품 화면만 연다, B2-34 4번). 그 탭에서 한 번만 (Q-EXT3)
  if (
    product !== null &&
    item.kind === "quantity" &&
    product.fillQuantity !== null
  ) {
    await writePendingFill({
      tabId,
      ingredientId: item.ingredientId,
      itemName: item.name,
      quantity: product.fillQuantity,
      productUrl: product.url,
      createdAt: deps.now(),
    });
  }
  await markOpened(view.view.today, message.weekStart, message.ingredientId);
  if (message.collapse) await writePanelUi({ expanded: false });
  await deps.navigateTab(tabId, url);
  return { kind: "opened" };
}

async function itemName(
  weekStart: string,
  ingredientId: number,
): Promise<string | null> {
  const view = await readWeekView(weekStart);
  return view === null ? null : (findItem(view, ingredientId)?.name ?? null);
}

async function saveProduct(
  message: Extract<ContentMessage, { type: "saveProduct" }>,
  tab: SenderTab,
  deps: HandleMessageDeps,
): Promise<SaveProductResult> {
  const name = await itemName(message.weekStart, message.ingredientId);
  if (name === null) return { kind: "unexpected" };
  const result = await saveCoupangProduct(
    deps,
    message.ingredientId,
    tab.url,
    message.unitAmount,
  );
  if (result.kind === "saved") {
    await writeNotice({ kind: "product_saved", itemName: name });
  }
  return result;
}

async function removeProduct(
  message: Extract<ContentMessage, { type: "removeProduct" }>,
  deps: HandleMessageDeps,
): Promise<RemoveProductResult> {
  const name = await itemName(message.weekStart, message.ingredientId);
  if (name === null) return { kind: "unexpected" };
  const result = await removeCoupangProduct(deps, message.ingredientId);
  if (result.kind === "removed") {
    await writeNotice({ kind: "product_removed", itemName: name });
  }
  return result;
}

async function takeFill(
  tab: SenderTab,
  deps: HandleMessageDeps,
): Promise<PendingFillReply> {
  const pending = await takePendingFill(tab.id);
  if (pending === null) return { kind: "none" };
  const { itemName, quantity } = pending;
  let notice: ResultNotice | null = null;
  if (deps.now() - pending.createdAt > PENDING_FILL_TIMEOUT_MS) {
    notice = { kind: "fill_failed", itemName, quantity };
  } else if (normalizeCoupangProductUrl(tab.url) !== pending.productUrl) {
    // 쿠팡이 다른 화면으로 넘김: 상품이 내려갔을 수 있다 (20.7 "열리지 않음")
    notice = {
      kind: "product_not_opened",
      itemName,
      ingredientId: pending.ingredientId,
    };
  }
  if (notice !== null) {
    await writeNotice(notice);
    return { kind: "notice", notice };
  }
  await writeFillInProgress(pending);
  return { kind: "fill", quantity };
}

async function reportFill(
  result: FillResult,
  tab: SenderTab,
): Promise<{ notice: ResultNotice } | { notice: null }> {
  const fill = await readFillInProgress(tab.id);
  if (fill === null) return { notice: null };
  await writeFillInProgress(null);
  const { itemName, quantity } = fill;
  const kind =
    result === "filled"
      ? "fill_done"
      : result === "not_found"
        ? "fill_not_found"
        : "fill_mismatch";
  const notice: ResultNotice = { kind, itemName, quantity };
  await writeNotice(notice);
  return { notice };
}

/** 판과 작은 창이 같이 쓰는 연결 메시지 (design-v3 35.3·35.5). fromPanel이면 성공 알림을 판의 결과 알림 자리에 둔다 */
async function dispatchConnection(
  message: ConnectionMessage,
  deps: HandleMessageDeps,
  fromPanel: boolean,
): Promise<Reply> {
  switch (message.type) {
    case "getConnection":
      return readConnection();
    case "pair": {
      const reply = await connect(deps, message.code);
      if (reply.kind === "paired" && fromPanel) {
        await writeNotice({ kind: "paired" });
      }
      return reply;
    }
    case "unpair":
      return disconnect(deps);
    case "closeConnectionNotice":
      await closeConnectionNotice();
      return readConnection();
  }
}

async function dispatchContent(
  message: ContentMessage,
  tab: SenderTab,
  deps: HandleMessageDeps,
): Promise<Reply> {
  const tabId = tab.id;
  switch (message.type) {
    case "getShoppingView":
      return getShoppingView(message.weekStart, deps);
    case "getPanelState": {
      const ui = await readPanelUi();
      const cached = await readCachedView(ui.weekStart);
      return {
        ui,
        cached: cached === null ? null : await withOpened(cached),
        notice: await takeNoticeForMount(),
      };
    }
    case "setPanelState":
      return writePanelUi(message.patch);
    case "reportMount":
      await deps.setTabMountStatus(tabId, message.status);
      return { ok: true };
    case "openItem":
    case "openSearch":
      return openItem(message, tabId, deps);
    case "closeNotice":
      await writeNotice(null);
      return { ok: true };
    case "saveProduct":
      return saveProduct(message, tab, deps);
    case "removeProduct":
      return removeProduct(message, deps);
    case "takePendingFill":
      return takeFill(tab, deps);
    case "reportFill":
      return reportFill(message.result, tab);
    case "startCartRun":
      return startCartRun(message.weekStart, message.ingredientIds, tab, deps);
    case "getCartRun":
      return getCartRun(deps);
    case "takeCartStep":
      return takeCartStep(tab, deps);
    case "beginBundleSelect":
      return beginBundleSelect(message.bundle, tab, deps);
    case "beginCartClick":
      return beginCartClick(message.bundle, tab, deps);
    case "reportCartStep":
      return reportCartStep(message.result, message.bundle, tab, deps);
    case "continueCartRun":
      return continueCartRun(tab, deps);
    case "stopCartRun":
      return stopCartRun(deps);
    case "closeCartRun":
      return closeCartRun(deps);
    case "openCart":
      await openCart(tab, deps);
      return { ok: true };
    case "getConnection":
    case "pair":
    case "unpair":
    case "closeConnectionNotice":
      return dispatchConnection(message, deps, true);
  }
}

export async function handleMessage(
  raw: unknown,
  sender: MessageSender,
  deps: HandleMessageDeps,
): Promise<Reply | null> {
  if (sender.id !== deps.extensionId) return null;

  // 우리 확장의 화면(팝업). 도구 막대의 작은 창에는 탭이 없고, 같은 화면을 탭으로 열면(E2E) 탭이 있다.
  // 콘텐츠 스크립트의 sender.url은 그 쿠팡 페이지 주소라 이 갈래에 들지 않는다
  const fromExtensionPage =
    sender.url?.startsWith(`chrome-extension://${deps.extensionId}/`) === true;
  if (sender.tab === undefined || fromExtensionPage) {
    if (!fromExtensionPage) return null;
    const message = parsePopupMessage(raw);
    if (message === null) return null;
    return message.type === "getActiveTabStatus"
      ? deps.getActiveTabStatus()
      : dispatchConnection(message, deps, false);
  }

  const { id, url } = sender.tab;
  if (id === undefined || url === undefined || !isCoupangTabUrl(url))
    return null;
  const message = parseContentMessage(raw);
  if (message === null) return null;
  return dispatchContent(message, { id, url }, deps);
}
