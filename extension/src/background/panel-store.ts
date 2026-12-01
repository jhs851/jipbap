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
  type ResultNotice,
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

/** 끼워 넣기 결과를 알린 탭 전부 (연결 바뀜을 알릴 탭, 아이콘 동작을 고칠 탭) */
export async function readAllTabStatuses(): Promise<
  { tabId: number; status: MountStatus }[]
> {
  const stored = await browser.storage.session.get(null);
  return Object.entries(stored).flatMap(([key, value]) => {
    if (!key.startsWith("tab:")) return [];
    const tabId = Number(key.slice("tab:".length));
    return Number.isSafeInteger(tabId)
      ? [{ tabId, status: value as MountStatus }]
      : [];
  });
}

// ---- 주마다 마지막 장보기 (품목을 열 때 주소를 여기서 찾는다. 콘텐츠 스크립트가 보낸 주소는 믿지 않는다) ----

function weekViewKey(weekStart: string): string {
  return `week:${weekStart}`;
}

export async function writeWeekView(view: ShoppingViewReady): Promise<void> {
  await browser.storage.session.set({
    [weekViewKey(view.view.weekStart)]: view,
  });
}

export async function readWeekView(
  weekStart: string,
): Promise<ShoppingViewReady | null> {
  const key = weekViewKey(weekStart);
  const stored = await browser.storage.session.get(key);
  return (stored[key] as ShoppingViewReady | undefined) ?? null;
}

// ---- 열어봄 (design-v2 20.5): 이 PC의 Chrome에만(storage.local), 주마다 따로, 한국 날짜가 바뀌면 모두 지운다 ----

const OPENED_KEY = "opened";

type OpenedStore = { date: string; weeks: Record<string, number[]> };

async function readOpenedStore(today: string): Promise<OpenedStore> {
  const stored = await browser.storage.local.get(OPENED_KEY);
  const value = stored[OPENED_KEY] as OpenedStore | undefined;
  if (value === undefined || value.date !== today) {
    const fresh: OpenedStore = { date: today, weeks: {} };
    await browser.storage.local.set({ [OPENED_KEY]: fresh });
    return fresh;
  }
  return value;
}

/** today는 서버의 오늘(장보기 응답의 today). 날짜가 바뀌었으면 지우고 빈 목록이다 */
export async function readOpened(
  today: string,
  weekStart: string,
): Promise<number[]> {
  return (await readOpenedStore(today)).weeks[weekStart] ?? [];
}

export async function markOpened(
  today: string,
  weekStart: string,
  ingredientId: number,
): Promise<void> {
  const store = await readOpenedStore(today);
  const before = store.weeks[weekStart] ?? [];
  if (before.includes(ingredientId)) return;
  store.weeks[weekStart] = [...before, ingredientId];
  await browser.storage.local.set({ [OPENED_KEY]: store });
}

// ---- 결과 알림 (design-v2 20.7): 하나만. 생긴 화면과 그 다음 화면까지 보이고, 그 다음 옮김에서 사라진다 ----

const NOTICE_KEY = "notice";

type StoredNotice = { notice: ResultNotice; mountsLeft: number };

export async function writeNotice(notice: ResultNotice | null): Promise<void> {
  if (notice === null) {
    await browser.storage.session.remove(NOTICE_KEY);
  } else {
    const stored: StoredNotice = { notice, mountsLeft: 1 };
    await browser.storage.session.set({ [NOTICE_KEY]: stored });
  }
}

/** 새 화면에 목록이 붙을 때 부른다. 남은 횟수를 하나 쓰고 알림을 준다 */
export async function takeNoticeForMount(): Promise<ResultNotice | null> {
  const stored = (await browser.storage.session.get(NOTICE_KEY))[NOTICE_KEY] as
    | StoredNotice
    | undefined;
  if (stored === undefined) return null;
  if (stored.mountsLeft <= 0) {
    await browser.storage.session.remove(NOTICE_KEY);
    return null;
  }
  await browser.storage.session.set({
    [NOTICE_KEY]: { ...stored, mountsLeft: stored.mountsLeft - 1 },
  });
  return stored.notice;
}

// ---- 채울 일 (F2-39, Q-EXT3): 품목을 눌러 연 그 탭에서 한 번만 ----

const PENDING_FILL_KEY = "pendingFill";
const FILL_IN_PROGRESS_KEY = "fillInProgress";

export type PendingFill = {
  tabId: number;
  ingredientId: number;
  itemName: string;
  quantity: number;
  /** 저장한 상품 주소 (서버가 맞춘 모양) */
  productUrl: string;
  createdAt: number;
};

/** 새로 적으면 앞의 채울 일은 버린다 (다른 품목을 누름) */
export async function writePendingFill(
  pending: PendingFill | null,
): Promise<void> {
  if (pending === null) await browser.storage.session.remove(PENDING_FILL_KEY);
  else await browser.storage.session.set({ [PENDING_FILL_KEY]: pending });
}

/** 그 탭의 채울 일을 꺼내고 지운다 (한 번만) */
export async function takePendingFill(
  tabId: number,
): Promise<PendingFill | null> {
  const stored = (await browser.storage.session.get(PENDING_FILL_KEY))[
    PENDING_FILL_KEY
  ] as PendingFill | undefined;
  if (stored === undefined || stored.tabId !== tabId) return null;
  await browser.storage.session.remove(PENDING_FILL_KEY);
  return stored;
}

/** 꺼낸 채울 일: 콘텐츠 스크립트가 결과를 알릴 때까지 둔다 (알림 글의 품목 이름과 수량) */
export async function writeFillInProgress(
  fill: PendingFill | null,
): Promise<void> {
  if (fill === null) await browser.storage.session.remove(FILL_IN_PROGRESS_KEY);
  else await browser.storage.session.set({ [FILL_IN_PROGRESS_KEY]: fill });
}

export async function readFillInProgress(
  tabId: number,
): Promise<PendingFill | null> {
  const stored = (await browser.storage.session.get(FILL_IN_PROGRESS_KEY))[
    FILL_IN_PROGRESS_KEY
  ] as PendingFill | undefined;
  return stored !== undefined && stored.tabId === tabId ? stored : null;
}
