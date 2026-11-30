/**
 * "모두 담기"(F2-41, design-v2 20.13-3)의 흐름. 서비스 워커가 쥐고, 품목마다 새로 뜨는 상품 화면의 콘텐츠 스크립트가 한 품목씩 한다.
 *
 * 한 품목: 서비스 워커가 지금 탭을 저장한 상품 주소로 옮김(navigating) → 새 화면이 takeCartStep으로 받아 감(working) →
 *   수량을 채우고 다시 읽음 → beginCartClick(clicked) → "장바구니 담기"를 누르고 담겼는지 봄 → reportCartStep →
 *   담겼으면 간격(gap)을 두고 continueCartRun으로 다음 품목. 한 탭에서 차례로 한다 (새 탭을 열지 않는다).
 *
 * 안전장치 (decisions.md "모두 담기" 행):
 * - 한 품목이라도 실패하면 거기서 멈춘다. 남은 품목은 "실패에서 멈춤".
 * - 멈추기: 누르기 전이면 누르지 않는다. 누른 뒤면 그 품목의 확인까지 마친다.
 * - 탭을 닫거나 그 탭이 다른 화면으로 옮겨 가면 멈춘다. 눌렀는데 확인 전에 화면이 바뀌면 "확인하지 못함".
 * - 이미 도는 중이면 두 번째는 시작하지 않는다. 담은 품목(확인하지 못한 품목 포함)은 오늘 다시 담지 않는다 (cart-store.ts).
 * - 콘텐츠 스크립트가 보낸 품목은 서비스 워커가 기억한 장보기의 지금 대상과 같을 때만 받는다. 주소는 기억한 장보기의 것만 쓴다.
 * 서비스 워커가 잠들어도 이어지도록 시간 초과는 메시지를 받을 때마다 다시 본다 (타이머에 기대지 않는다).
 */
import { normalizeCoupangProductUrl } from "../../../domain/coupang-product.ts";
import { type CartBundle, cartTargetsOf } from "../cart-targets.ts";
import {
  CART_BETWEEN_ITEMS_MS,
  CART_NAVIGATION_TIMEOUT_MS,
  CART_STEP_TIMEOUT_MS,
  pickDelay,
} from "../cart-timing.ts";
import { isProductPage } from "../coupang-pages.ts";
import type {
  BeginBundleSelectReply,
  BeginCartClickReply,
  CartItemOutcome,
  CartRemainReason,
  CartRunReply,
  CartRunView,
  CartStepResult,
  ReportCartStepReply,
  StartCartRunReply,
  TakeCartStepReply,
} from "../messages.ts";
import {
  type CartRun,
  readCartMarks,
  readCartRun,
  writeCartMark,
  writeCartRun,
} from "./cart-store.ts";
import {
  readWeekView,
  writeNotice,
  writePanelUi,
  writePendingFill,
} from "./panel-store.ts";
import { isCoupangUrl } from "./tab-status.ts";

export type CartRunDeps = {
  navigateTab: (tabId: number, url: string) => Promise<void>;
  now: () => number;
  /** 0 이상 1 미만 (품목 사이 간격) */
  random: () => number;
};

type Tab = { id: number; url: string };

/** 쿠팡 장바구니 화면 (2026-11-30 심바 PC에서 받은 주소, src/coupang-pages.ts) */
export const COUPANG_CART_URL = "https://cart.coupang.com/cartView.pang";

export function cartRunViewOf(run: CartRun): CartRunView {
  return {
    weekStart: run.weekStart,
    state:
      run.phase === "finished"
        ? "finished"
        : run.stopRequested
          ? "stopping"
          : "running",
    index: run.index,
    items: run.items.map(
      ({ ingredientId, name, quantity, unit, bundle, outcome }) => ({
        ingredientId,
        name,
        quantity,
        unit,
        bundle,
        outcome,
      }),
    ),
    excluded: run.excluded,
  };
}

function viewOf(run: CartRun | null): CartRunView | null {
  return run === null ? null : cartRunViewOf(run);
}

/**
 * 멈춘다. 지금 품목은 이미 결과가 있으면 그대로, 없으면 current(없으면 rest 이유의 "남음"), 그 뒤 품목은 rest 이유의 "남음".
 */
function finish(
  run: CartRun,
  current: CartItemOutcome | null,
  rest: CartRemainReason,
): CartRun {
  const remaining: CartItemOutcome = { kind: "remaining", reason: rest };
  return {
    ...run,
    phase: "finished",
    items: run.items.map((item, i) => {
      if (i < run.index) return item;
      if (i === run.index)
        return { ...item, outcome: item.outcome ?? current ?? remaining };
      return { ...item, outcome: remaining };
    }),
  };
}

async function markCurrent(
  run: CartRun,
  mark: "added" | "unconfirmed",
): Promise<void> {
  const item = run.items[run.index];
  if (item !== undefined)
    await writeCartMark(run.today, run.weekStart, item.ingredientId, mark);
}

/** 눌렀는데 확인하기 전에 끊김: 담겼을 수 있어 "확인 필요"로 기억한다 (다음 모두 담기에서 빠진다) */
async function finishUnconfirmed(
  run: CartRun,
  rest: CartRemainReason,
): Promise<CartRun> {
  await markCurrent(run, "unconfirmed");
  return finish(run, { kind: "failed", reason: "unconfirmed" }, rest);
}

/** 탭이 그 품목을 떠남 (닫음, 다른 화면으로 옮김, 시간 안에 소식이 없음) */
async function leaveTab(run: CartRun): Promise<CartRun> {
  return run.phase === "clicked"
    ? finishUnconfirmed(run, "tab_left")
    : finish(run, null, "tab_left");
}

/** 시간 초과를 반영한 지금 한 번 (메시지를 받을 때마다) */
async function loadRun(deps: CartRunDeps): Promise<CartRun | null> {
  const run = await readCartRun();
  if (run === null || run.phase === "finished") return run;
  const limit =
    run.phase === "navigating" || run.phase === "bundling"
      ? CART_NAVIGATION_TIMEOUT_MS
      : CART_STEP_TIMEOUT_MS;
  if (deps.now() - run.phaseAt <= limit) return run;
  const expired =
    run.phase === "navigating"
      ? finish(run, { kind: "failed", reason: "not_opened" }, "after_failure")
      : await leaveTab(run);
  await writeCartRun(expired);
  return expired;
}

/** 지금 품목의 상품 화면으로 옮긴다. 주소가 쿠팡 상품 화면이 아니거나 탭이 없으면 멈춘다 */
async function openCurrent(run: CartRun, deps: CartRunDeps): Promise<CartRun> {
  const item = run.items[run.index];
  if (
    item === undefined ||
    !isCoupangUrl(item.productUrl) ||
    !isProductPage(item.productUrl)
  ) {
    const failed = finish(
      run,
      { kind: "failed", reason: "not_opened" },
      "after_failure",
    );
    await writeCartRun(failed);
    return failed;
  }
  const navigating: CartRun = {
    ...run,
    phase: "navigating",
    phaseAt: deps.now(),
  };
  await writeCartRun(navigating);
  try {
    await deps.navigateTab(run.tabId, item.productUrl);
    return navigating;
  } catch {
    const left = finish(navigating, null, "tab_left");
    await writeCartRun(left);
    return left;
  }
}

export async function getCartRun(deps: CartRunDeps): Promise<CartRunReply> {
  return { run: viewOf(await loadRun(deps)) };
}

export async function startCartRun(
  weekStart: string,
  ingredientIds: readonly number[],
  tab: Tab,
  deps: CartRunDeps,
): Promise<StartCartRunReply> {
  const before = await loadRun(deps);
  if (before !== null && before.phase !== "finished") {
    return { kind: "busy", run: cartRunViewOf(before) };
  }
  const week = await readWeekView(weekStart);
  const list = week?.view.list ?? null;
  if (week === null || list === null || week.view.period === "past") {
    return { kind: "changed" };
  }
  const marks = await readCartMarks(week.view.today, weekStart);
  const { targets, excluded } = cartTargetsOf(list, marks);
  const sameTargets =
    targets.length === ingredientIds.length &&
    targets.every((target, i) => target.ingredientId === ingredientIds[i]);
  if (!sameTargets) return { kind: "changed" };

  // 다른 동작의 결과 알림·채울 일은 사라진다. 진행 중에는 판이 펼쳐진 채다 (20.13-3 "진행")
  await writeNotice(null);
  await writePendingFill(null);
  await writePanelUi({ expanded: true });
  const run = await openCurrent(
    {
      tabId: tab.id,
      today: week.view.today,
      weekStart,
      items: targets.map((target) => ({
        ...target,
        outcome: null,
        bundle: null,
      })),
      index: 0,
      excluded,
      phase: "navigating",
      phaseAt: deps.now(),
      stopRequested: false,
    },
    deps,
  );
  return { kind: "started", run: cartRunViewOf(run) };
}

/** 새 화면이 뜰 때 한 번. 이 탭이 지금 품목의 상품 화면이면 채울 수량을 준다 */
export async function takeCartStep(
  tab: Tab,
  deps: CartRunDeps,
): Promise<TakeCartStepReply> {
  const run = await loadRun(deps);
  if (run === null || run.phase === "finished" || run.tabId !== tab.id) {
    return { run: viewOf(run), quantity: null, unit: null, resumeBundle: null };
  }
  const item = run.items[run.index];
  // 묶음 옵션을 누르자 쿠팡이 같은 상품의 주소(옵션 번호만 다름)로 화면을 새로 읽었다: 이어서 한다
  if (
    run.phase === "bundling" &&
    item !== undefined &&
    productIdOf(tab.url) === productIdOf(item.productUrl)
  ) {
    const resumed: CartRun = {
      ...run,
      phase: "working",
      phaseAt: deps.now(),
    };
    await writeCartRun(resumed);
    return {
      run: cartRunViewOf(resumed),
      quantity: item.quantity,
      unit: item.unit,
      resumeBundle: run.bundleSelecting ?? null,
    };
  }
  if (run.phase === "navigating" && item !== undefined) {
    if (normalizeCoupangProductUrl(tab.url) === item.productUrl) {
      const working: CartRun = {
        ...run,
        phase: "working",
        phaseAt: deps.now(),
      };
      await writeCartRun(working);
      return {
        run: cartRunViewOf(working),
        quantity: item.quantity,
        unit: item.unit,
        resumeBundle: null,
      };
    }
    // 쿠팡이 다른 화면(첫 화면, 로그인 등)으로 넘김: 상품이 내려갔을 수 있다
    const failed = finish(
      run,
      { kind: "failed", reason: "not_opened" },
      "after_failure",
    );
    await writeCartRun(failed);
    return {
      run: cartRunViewOf(failed),
      quantity: null,
      unit: null,
      resumeBundle: null,
    };
  }
  // 채우는 중·누른 뒤·간격 중에 이 탭에 새 화면이 떴다: 사람이 옮겼거나 새로 고쳤다
  const left = await leaveTab(run);
  await writeCartRun(left);
  return {
    run: cartRunViewOf(left),
    quantity: null,
    unit: null,
    resumeBundle: null,
  };
}

/** 상품 번호 (`/vp/products/{번호}`). 옵션을 바꾸면 itemId·vendorItemId만 바뀌고 이 번호는 같다고 본다 */
function productIdOf(url: string): string | null {
  try {
    const { origin, pathname } = new URL(url);
    const match = /^\/vp\/products\/(\d+)/.exec(pathname);
    return origin === "https://www.coupang.com" && match !== null
      ? (match[1] ?? null)
      : null;
  } catch {
    return null;
  }
}

/** 묶음 옵션을 누르기 직전. 멈추기를 눌렀으면 누르지 않는다 */
export async function beginBundleSelect(
  bundle: CartBundle,
  tab: Tab,
  deps: CartRunDeps,
): Promise<BeginBundleSelectReply> {
  const run = await loadRun(deps);
  if (run === null || run.tabId !== tab.id || run.phase !== "working") {
    return { run: viewOf(run), go: false };
  }
  if (run.stopRequested) {
    const stopped = finish(run, null, "stopped");
    await writeCartRun(stopped);
    return { run: cartRunViewOf(stopped), go: false };
  }
  const bundling: CartRun = {
    ...run,
    phase: "bundling",
    phaseAt: deps.now(),
    bundleSelecting: bundle,
  };
  await writeCartRun(bundling);
  return { run: cartRunViewOf(bundling), go: true };
}

/** 지금 품목에 묶음 개수를 적는다 (진행 상자·결과 목록이 실제 담은 모양을 보이게) */
function withBundle(run: CartRun, bundle: CartBundle | null): CartRun {
  return {
    ...run,
    items: run.items.map((item, i) =>
      i === run.index ? { ...item, bundle } : item,
    ),
  };
}

export async function beginCartClick(
  bundle: CartBundle | null,
  tab: Tab,
  deps: CartRunDeps,
): Promise<BeginCartClickReply> {
  const run = await loadRun(deps);
  if (
    run === null ||
    run.tabId !== tab.id ||
    (run.phase !== "working" && run.phase !== "bundling")
  ) {
    return { run: viewOf(run), go: false };
  }
  if (run.stopRequested) {
    const stopped = finish(run, null, "stopped");
    await writeCartRun(stopped);
    return { run: cartRunViewOf(stopped), go: false };
  }
  const clicked: CartRun = {
    ...withBundle(run, bundle),
    phase: "clicked",
    phaseAt: deps.now(),
  };
  await writeCartRun(clicked);
  return { run: cartRunViewOf(clicked), go: true };
}

export async function reportCartStep(
  result: CartStepResult,
  bundle: CartBundle | null,
  tab: Tab,
  deps: CartRunDeps,
): Promise<ReportCartStepReply> {
  const loaded = await loadRun(deps);
  if (
    loaded === null ||
    loaded.tabId !== tab.id ||
    (loaded.phase !== "working" &&
      loaded.phase !== "bundling" &&
      loaded.phase !== "clicked")
  ) {
    return { run: viewOf(loaded), delayMs: null };
  }
  const run = withBundle(loaded, bundle);
  let next: CartRun;
  let delayMs: number | null = null;
  if (result === "added" && run.phase === "clicked") {
    await markCurrent(run, "added");
    const added: CartRun = {
      ...run,
      items: run.items.map((item, i) =>
        i === run.index ? { ...item, outcome: { kind: "added" } } : item,
      ),
    };
    if (run.index === run.items.length - 1 || run.stopRequested) {
      // 마지막 품목이면 남은 품목이 없어 이유는 쓰이지 않는다
      next = finish(added, null, "stopped");
    } else {
      delayMs = pickDelay(CART_BETWEEN_ITEMS_MS, deps.random);
      next = { ...added, phase: "gap", phaseAt: deps.now() };
    }
  } else if (result === "added" || result === "unconfirmed") {
    // "담음"은 누른 뒤에만 믿는다. 누르기 전에 온 "담음"은 확인하지 못한 것으로 본다
    next = await finishUnconfirmed(run, "after_failure");
  } else {
    next = finish(run, { kind: "failed", reason: result }, "after_failure");
  }
  await writeCartRun(next);
  return { run: cartRunViewOf(next), delayMs };
}

export async function continueCartRun(
  tab: Tab,
  deps: CartRunDeps,
): Promise<CartRunReply> {
  const run = await loadRun(deps);
  if (run === null || run.tabId !== tab.id || run.phase !== "gap") {
    return { run: viewOf(run) };
  }
  if (run.stopRequested) {
    const stopped = finish(run, null, "stopped");
    await writeCartRun(stopped);
    return { run: cartRunViewOf(stopped) };
  }
  return {
    run: cartRunViewOf(
      await openCurrent({ ...run, index: run.index + 1 }, deps),
    ),
  };
}

/**
 * 멈추기. 옮기는 중·간격 중이면 바로 멈춘다(지금 품목은 누르지 않았거나 이미 담았다).
 * 채우는 중이면 누르기 전에 멈추도록 표시만 하고, 누른 뒤면 그 품목의 확인까지 마친 뒤 멈춘다.
 */
export async function stopCartRun(deps: CartRunDeps): Promise<CartRunReply> {
  const run = await loadRun(deps);
  if (run === null || run.phase === "finished") return { run: viewOf(run) };
  const next =
    run.phase === "navigating" || run.phase === "gap"
      ? finish(run, null, "stopped")
      : { ...run, stopRequested: true };
  await writeCartRun(next);
  return { run: cartRunViewOf(next) };
}

/** 결과 목록을 닫는다. 도는 중에는 닫지 않는다 */
export async function closeCartRun(deps: CartRunDeps): Promise<CartRunReply> {
  const run = await loadRun(deps);
  if (run === null || run.phase !== "finished") return { run: viewOf(run) };
  await writeCartRun(null);
  return { run: null };
}

/** 그 탭이 닫혔다 (browser.tabs.onRemoved) */
export async function cartTabRemoved(
  tabId: number,
  deps: CartRunDeps,
): Promise<void> {
  const run = await loadRun(deps);
  if (run === null || run.phase === "finished" || run.tabId !== tabId) return;
  await writeCartRun(await leaveTab(run));
}

/** 결과 목록의 "장바구니 보기": 지금 탭에서 쿠팡 장바구니를 연다 */
export async function openCart(tab: Tab, deps: CartRunDeps): Promise<void> {
  await deps.navigateTab(tab.id, COUPANG_CART_URL);
}
