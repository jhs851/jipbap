import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";
import {
  CART_BETWEEN_ITEMS_MS,
  CART_NAVIGATION_TIMEOUT_MS,
  CART_STEP_TIMEOUT_MS,
} from "../cart-timing.ts";
import type { CartRunView } from "../messages.ts";
import { COUPANG_CART_URL, cartTabRemoved } from "./cart-run.ts";
import { type HandleMessageDeps, handleMessage } from "./handle-message.ts";
import {
  fakeApi,
  json,
  shoppingItem,
  shoppingView,
} from "./testing/fake-api.ts";

/**
 * F2-41 "모두 담기"의 서비스 워커 흐름 (design-v2 20.13-3). 상품 화면에서 하는 일(채우기·누르기·확인)은 E2E(e2e/f2-41.e2e.ts)가 본다.
 */

function saved(item: ShoppingItemView, fill: number | null): ShoppingItemView {
  return {
    ...item,
    coupangProduct: {
      url: `https://www.coupang.com/vp/products/${item.ingredientId}`,
      unitAmount: 500,
      fillQuantity: fill,
    },
  };
}

const MOKSAL = saved(shoppingItem(1, "목살"), 1);
const TOFU = saved(shoppingItem(2, "두부"), 2);
const RICE = saved(shoppingItem(3, "현미밥"), 3);
const ONION = shoppingItem(4, "양파");

const clock = { now: 1_000_000 };
const TAB = 7;

function productTab(id: number, tabId = TAB) {
  return {
    id: "our-id",
    tab: {
      id: tabId,
      url: `https://www.coupang.com/vp/products/${id}?src=1`,
    },
  };
}
const homeTab = {
  id: "our-id",
  tab: { id: TAB, url: "https://www.coupang.com/" },
};

function setup(
  items: ShoppingItemView[] = [MOKSAL, ONION, TOFU, RICE],
  today = "2026-12-06",
) {
  const api = fakeApi({
    "/api/today": json({ ok: true, today, weekStart: "2026-11-30" }),
    "/api/weeks/2026-12-07/shopping-list": json({
      ok: true,
      view: { ...shoppingView("2026-12-07", 1, true, items), today },
    }),
  });
  const navigateTab = vi.fn(async (_tabId: number, _url: string) => {});
  const deps: HandleMessageDeps = {
    ...api.deps,
    extensionId: "our-id",
    setTabMountStatus: vi.fn(async () => {}),
    getActiveTabStatus: vi.fn(async () => ({
      status: "failed" as const,
      tabId: TAB,
    })),
    navigateTab,
    now: () => clock.now,
    random: () => 0.5,
  };
  const send = (message: unknown, sender: unknown = homeTab) =>
    handleMessage(message, sender as never, deps) as Promise<
      Record<string, unknown>
    >;
  return { deps, navigateTab, send };
}

function runOf(reply: Record<string, unknown> | null): CartRunView {
  return reply?.run as CartRunView;
}

async function start(send: ReturnType<typeof setup>["send"], ids = [1, 2, 3]) {
  await send({ type: "getShoppingView", weekStart: "2026-12-07" });
  return send({
    type: "startCartRun",
    weekStart: "2026-12-07",
    ingredientIds: ids,
  });
}

/** 한 품목을 끝까지 (새 화면 → 누르기 → 담음) */
async function addItem(send: ReturnType<typeof setup>["send"], id: number) {
  expect(await send({ type: "takeCartStep" }, productTab(id))).toMatchObject({
    quantity: expect.any(Number),
  });
  expect(
    await send({ type: "beginCartClick", bundle: null }, productTab(id)),
  ).toMatchObject({
    go: true,
  });
  return send(
    { type: "reportCartStep", result: "added", bundle: null },
    productTab(id),
  );
}

beforeEach(() => {
  fakeBrowser.reset();
  clock.now = 1_000_000;
});

describe("F2-41 시작과 한 탭에서 차례로", () => {
  it("1번: 확인한 대상 그대로 시작하고, 지금 탭을 첫 품목의 저장한 상품 주소로 옮긴다 (새 탭을 열지 않는다)", async () => {
    const { send, navigateTab } = setup();
    const reply = await start(send);
    expect(reply).toMatchObject({ kind: "started" });
    expect(runOf(reply)).toMatchObject({
      state: "running",
      index: 0,
      excluded: { noProduct: 1, stock: 0, home: 0, already: 0 },
    });
    expect(runOf(reply).items.map((i) => [i.name, i.quantity])).toEqual([
      ["목살", 1],
      ["두부", 2],
      ["현미밥", 3],
    ]);
    expect(navigateTab).toHaveBeenCalledExactlyOnceWith(
      TAB,
      "https://www.coupang.com/vp/products/1",
    );
  });

  it("확인한 품목이 지금 대상과 다르면 시작하지 않는다 (페이지가 보낸 목록을 그대로 믿지 않는다)", async () => {
    const { send, navigateTab } = setup();
    expect(await start(send, [1, 2])).toEqual({ kind: "changed" });
    expect(await start(send, [1, 2, 4])).toEqual({ kind: "changed" });
    expect(navigateTab).not.toHaveBeenCalled();
  });

  it("8번: 담고 나면 사람 같은 간격을 두고, 간격 뒤에 같은 탭에서 다음 품목을 연다", async () => {
    const { send, navigateTab } = setup();
    await start(send);
    const reported = await addItem(send, 1);
    expect(reported.delayMs).toBe(3_500);
    expect(reported.delayMs).toBeGreaterThanOrEqual(CART_BETWEEN_ITEMS_MS.min);
    expect(navigateTab).toHaveBeenCalledTimes(1);
    expect(
      runOf(await send({ type: "continueCartRun" }, productTab(1))),
    ).toMatchObject({ index: 1, state: "running" });
    expect(navigateTab).toHaveBeenLastCalledWith(
      TAB,
      "https://www.coupang.com/vp/products/2",
    );
  });

  it("7번: 끝까지 돌면 결과에 품목마다 담음, 담은 기록이 남아 품목 줄에 보인다", async () => {
    const { send } = setup();
    await start(send);
    for (const id of [1, 2]) {
      await addItem(send, id);
      await send({ type: "continueCartRun" }, productTab(id));
    }
    const last = await addItem(send, 3);
    expect(last.delayMs).toBeNull();
    expect(runOf(last).state).toBe("finished");
    expect(runOf(last).items.map((i) => i.outcome)).toEqual([
      { kind: "added" },
      { kind: "added" },
      { kind: "added" },
    ]);
    const view = await send({
      type: "getShoppingView",
      weekStart: "2026-12-07",
    });
    expect(view.cartMarks).toEqual([
      { ingredientId: 1, mark: "added" },
      { ingredientId: 2, mark: "added" },
      { ingredientId: 3, mark: "added" },
    ]);
  });

  it("다른 탭에서 뜬 화면에는 채울 일이 없다", async () => {
    const { send } = setup();
    await start(send);
    expect(
      await send({ type: "takeCartStep" }, productTab(1, 99)),
    ).toMatchObject({ quantity: null, run: { state: "running" } });
  });
});

describe("F2-41 3번: 실패하면 그 품목에서 멈춘다", () => {
  it.each([
    "quantity_not_found",
    "quantity_mismatch",
    "button_not_found",
  ] as const)(
    "%s → 다음 품목을 열지 않고, 남은 품목은 실패에서 멈춤",
    async (result) => {
      const { send, navigateTab } = setup();
      await start(send);
      await send({ type: "takeCartStep" }, productTab(1));
      const reply = await send(
        { type: "reportCartStep", result, bundle: null },
        productTab(1),
      );
      expect(reply.delayMs).toBeNull();
      expect(runOf(reply).state).toBe("finished");
      expect(runOf(reply).items.map((i) => i.outcome)).toEqual([
        { kind: "failed", reason: result },
        { kind: "remaining", reason: "after_failure" },
        { kind: "remaining", reason: "after_failure" },
      ]);
      expect(navigateTab).toHaveBeenCalledTimes(1);
    },
  );

  it("상품 화면이 열리지 않음: 쿠팡이 다른 화면으로 넘기면 그 화면의 목록이 알아챈다", async () => {
    const { send } = setup();
    await start(send);
    const reply = await send({ type: "takeCartStep" }, homeTab);
    expect(reply.quantity).toBeNull();
    expect(runOf(reply).items[0]?.outcome).toEqual({
      kind: "failed",
      reason: "not_opened",
    });
  });

  it("상품 화면이 열리지 않음: 시간 안에 화면이 뜨지 않으면 (로그인 화면 등 목록이 붙지 않는 곳)", async () => {
    const { send } = setup();
    await start(send);
    clock.now += CART_NAVIGATION_TIMEOUT_MS + 1;
    expect(runOf(await send({ type: "getCartRun" })).items[0]?.outcome).toEqual(
      { kind: "failed", reason: "not_opened" },
    );
  });

  it("담겼는지 확인하지 못함: 담음으로 세지 않고, 확인 필요로 기억해 다음 모두 담기에서 빠진다", async () => {
    const { send } = setup();
    await start(send);
    await send({ type: "takeCartStep" }, productTab(1));
    await send({ type: "beginCartClick", bundle: null }, productTab(1));
    const reply = await send(
      { type: "reportCartStep", result: "unconfirmed", bundle: null },
      productTab(1),
    );
    expect(runOf(reply).items[0]?.outcome).toEqual({
      kind: "failed",
      reason: "unconfirmed",
    });
    const view = await send({
      type: "getShoppingView",
      weekStart: "2026-12-07",
    });
    expect(view.cartMarks).toEqual([{ ingredientId: 1, mark: "unconfirmed" }]);
    // 다음 모두 담기의 대상은 두부·현미밥
    await send({ type: "closeCartRun" });
    expect(await start(send, [2, 3])).toMatchObject({ kind: "started" });
  });

  it("누르기 전에 온 '담음'은 믿지 않는다 (확인하지 못함)", async () => {
    const { send } = setup();
    await start(send);
    await send({ type: "takeCartStep" }, productTab(1));
    const reply = await send(
      { type: "reportCartStep", result: "added", bundle: null },
      productTab(1),
    );
    expect(runOf(reply).items[0]?.outcome).toEqual({
      kind: "failed",
      reason: "unconfirmed",
    });
  });
});

describe("묶음 옵션 (20.13-3)", () => {
  it('묶음으로 담으면 결과 품목에 그 묶음이 남는다 (진행 상자·결과 목록의 "{k}{단위} 묶음 {n/k}개")', async () => {
    const { send } = setup();
    await start(send);
    await send({ type: "takeCartStep" }, productTab(1));
    const begin = await send(
      { type: "beginCartClick", bundle: { size: 2, unit: "개" } },
      productTab(1),
    );
    expect(runOf(begin).items[0]?.bundle).toEqual({ size: 2, unit: "개" });
    const reply = await send(
      {
        type: "reportCartStep",
        result: "added",
        bundle: { size: 2, unit: "개" },
      },
      productTab(1),
    );
    expect(runOf(reply).items[0]).toMatchObject({
      bundle: { size: 2, unit: "개" },
      outcome: { kind: "added" },
    });
  });

  it("묶음 옵션을 누르자 쿠팡이 같은 상품의 다른 옵션 주소로 화면을 새로 읽으면, 그 화면에서 이어서 한다", async () => {
    const { send } = setup();
    await start(send);
    await send({ type: "takeCartStep" }, productTab(1));
    expect(
      await send(
        { type: "beginBundleSelect", bundle: { size: 2, unit: "개" } },
        productTab(1),
      ),
    ).toMatchObject({ go: true });
    const reloaded = {
      id: "our-id",
      tab: {
        id: TAB,
        url: "https://www.coupang.com/vp/products/1?itemId=9&vendorItemId=8",
      },
    };
    expect(await send({ type: "takeCartStep" }, reloaded)).toMatchObject({
      quantity: 1,
      resumeBundle: { size: 2, unit: "개" },
      run: { state: "running" },
    });
    expect(
      await send(
        { type: "beginCartClick", bundle: { size: 2, unit: "개" } },
        reloaded,
      ),
    ).toMatchObject({ go: true });
  });

  it("묶음 옵션을 누른 뒤 다른 상품 화면이 뜨면 탭을 떠나 멈춤", async () => {
    const { send } = setup();
    await start(send);
    await send({ type: "takeCartStep" }, productTab(1));
    await send(
      { type: "beginBundleSelect", bundle: { size: 2, unit: "개" } },
      productTab(1),
    );
    const reply = await send({ type: "takeCartStep" }, productTab(2));
    expect(reply.quantity).toBeNull();
    expect(runOf(reply).items[0]?.outcome).toEqual({
      kind: "remaining",
      reason: "tab_left",
    });
  });

  it("멈추기를 눌렀으면 묶음 옵션도 누르지 않는다", async () => {
    const { send } = setup();
    await start(send);
    await send({ type: "takeCartStep" }, productTab(1));
    await send({ type: "stopCartRun" });
    const reply = await send(
      { type: "beginBundleSelect", bundle: { size: 2, unit: "개" } },
      productTab(1),
    );
    expect(reply.go).toBe(false);
    expect(runOf(reply).state).toBe("finished");
  });

  it("묶음을 고르지 못하면 그 n과 함께 실패로 멈춘다", async () => {
    const { send } = setup();
    await start(send);
    await send({ type: "takeCartStep" }, productTab(1));
    const reply = await send(
      {
        type: "reportCartStep",
        result: "bundle_not_selected",
        bundle: { size: 4, unit: "개" },
      },
      productTab(1),
    );
    expect(runOf(reply).items[0]).toMatchObject({
      bundle: { size: 4, unit: "개" },
      outcome: { kind: "failed", reason: "bundle_not_selected" },
    });
    expect(runOf(reply).state).toBe("finished");
  });
});

describe("F2-41 5번: 두 번 담기 방지", () => {
  it("도는 중에 다시 시작하면 두 번째는 시작되지 않는다", async () => {
    const { send, navigateTab } = setup();
    await start(send);
    expect(await start(send)).toMatchObject({ kind: "busy" });
    expect(navigateTab).toHaveBeenCalledTimes(1);
  });

  it("같은 날 같은 주에서 이미 담은 품목은 대상이 아니다. 날짜가 바뀌면 기록을 지운다", async () => {
    const { send } = setup();
    await start(send, [1, 2, 3]);
    await addItem(send, 1);
    await send({ type: "stopCartRun" });
    await send({ type: "closeCartRun" });
    expect(await start(send, [1, 2, 3])).toEqual({ kind: "changed" });
    await send({ type: "closeCartRun" });

    const next = setup(undefined, "2026-12-07");
    await next.send({ type: "getShoppingView", weekStart: "2026-12-07" });
    expect(
      await next.send({ type: "getShoppingView", weekStart: "2026-12-07" }),
    ).toMatchObject({ cartMarks: [] });
  });
});

describe("F2-41 6번: 멈추기와 탭을 떠남", () => {
  it("채우는 중에 멈추기 → 누르기 직전에 누르지 않고 멈춘다. 지금과 남은 품목은 멈춤", async () => {
    const { send } = setup();
    await start(send);
    await send({ type: "takeCartStep" }, productTab(1));
    expect(runOf(await send({ type: "stopCartRun" })).state).toBe("stopping");
    const begin = await send(
      { type: "beginCartClick", bundle: null },
      productTab(1),
    );
    expect(begin.go).toBe(false);
    expect(runOf(begin).items.map((i) => i.outcome)).toEqual([
      { kind: "remaining", reason: "stopped" },
      { kind: "remaining", reason: "stopped" },
      { kind: "remaining", reason: "stopped" },
    ]);
  });

  it("누른 뒤에 멈추기 → 그 품목은 확인까지 마쳐 담음, 다음 품목은 열지 않는다", async () => {
    const { send, navigateTab } = setup();
    await start(send);
    await send({ type: "takeCartStep" }, productTab(1));
    await send({ type: "beginCartClick", bundle: null }, productTab(1));
    await send({ type: "stopCartRun" });
    const reply = await send(
      { type: "reportCartStep", result: "added", bundle: null },
      productTab(1),
    );
    expect(reply.delayMs).toBeNull();
    expect(runOf(reply).items.map((i) => i.outcome?.kind)).toEqual([
      "added",
      "remaining",
      "remaining",
    ]);
    expect(navigateTab).toHaveBeenCalledTimes(1);
  });

  it("간격 중에 멈추기 → 바로 멈추고 다음 품목을 열지 않는다", async () => {
    const { send, navigateTab } = setup();
    await start(send);
    await addItem(send, 1);
    expect(runOf(await send({ type: "stopCartRun" })).state).toBe("finished");
    expect(
      runOf(await send({ type: "continueCartRun" }, productTab(1))).index,
    ).toBe(0);
    expect(navigateTab).toHaveBeenCalledTimes(1);
  });

  it("탭을 닫으면 그 자리에서 멈춘다 (남은 품목은 탭을 떠나 멈춤). 누른 뒤 닫으면 확인하지 못함", async () => {
    const { send, deps } = setup();
    await start(send);
    await send({ type: "takeCartStep" }, productTab(1));
    await send({ type: "beginCartClick", bundle: null }, productTab(1));
    await cartTabRemoved(TAB, deps);
    expect(
      runOf(await send({ type: "getCartRun" })).items.map((i) => i.outcome),
    ).toEqual([
      { kind: "failed", reason: "unconfirmed" },
      { kind: "remaining", reason: "tab_left" },
      { kind: "remaining", reason: "tab_left" },
    ]);
  });

  it("채우는 중에 그 탭에서 다른 쿠팡 화면이 뜨면(사람이 옮김) 탭을 떠나 멈춤", async () => {
    const { send } = setup();
    await start(send);
    await send({ type: "takeCartStep" }, productTab(1));
    const reply = await send({ type: "takeCartStep" }, homeTab);
    expect(runOf(reply).items.map((i) => i.outcome)).toEqual([
      { kind: "remaining", reason: "tab_left" },
      { kind: "remaining", reason: "tab_left" },
      { kind: "remaining", reason: "tab_left" },
    ]);
  });

  it("채우는 중에 소식이 끊기면(쿠팡 밖으로 옮김) 시간이 지나 탭을 떠나 멈춤", async () => {
    const { send } = setup();
    await start(send);
    await send({ type: "takeCartStep" }, productTab(1));
    clock.now += CART_STEP_TIMEOUT_MS + 1;
    expect(runOf(await send({ type: "getCartRun" })).state).toBe("finished");
  });
});

describe("결과 목록", () => {
  it("도는 중에는 닫히지 않고, 끝난 뒤 닫으면 없어진다", async () => {
    const { send } = setup();
    await start(send);
    expect(runOf(await send({ type: "closeCartRun" }))).not.toBeNull();
    await send({ type: "stopCartRun" });
    expect(await send({ type: "closeCartRun" })).toEqual({ run: null });
  });

  it("장바구니 보기는 지금 탭에서 쿠팡 장바구니를 연다", async () => {
    const { send, navigateTab } = setup();
    await send({ type: "openCart" });
    expect(navigateTab).toHaveBeenCalledExactlyOnceWith(TAB, COUPANG_CART_URL);
  });
});
