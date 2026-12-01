import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { type HandleMessageDeps, handleMessage } from "./handle-message.ts";
import {
  fakeApi,
  json,
  shoppingItem,
  shoppingView,
} from "./testing/fake-api.ts";

const MOKSAL = shoppingItem(
  11,
  "목살",
  "https://www.coupang.com/np/search?q=%EB%8F%BC%EC%A7%80%20%EB%AA%A9%EC%82%B4%20%EA%B5%AC%EC%9D%B4%EC%9A%A9%20500g",
);
const BROKEN = shoppingItem(
  12,
  "이상한 품목",
  "https://example.com/np/search?q=x",
);

const clock = { now: 1_000_000 };

function setup(today = "2026-12-06") {
  const api = fakeApi({
    "/api/today": json({ ok: true, today, weekStart: "2026-11-30" }),
    "/api/weeks/2026-12-07/shopping-list": json({
      ok: true,
      view: { ...shoppingView("2026-12-07", 1, true, [MOKSAL, BROKEN]), today },
    }),
    "/api/weeks/2026-11-30/shopping-list": json({
      ok: true,
      view: shoppingView("2026-11-30", 0, true),
    }),
  });
  const deps: HandleMessageDeps = {
    ...api.deps,
    extensionId: "our-id",
    setTabMountStatus: vi.fn(async () => {}),
    getActiveTabStatus: vi.fn(async () => ({
      status: "failed" as const,
      tabId: 7,
    })),
    navigateTab: vi.fn(async () => {}),
    now: () => clock.now,
    random: () => 0.5,
  };
  return { deps, calls: api.calls };
}

const coupangTab = {
  id: "our-id",
  tab: { id: 7, url: "https://www.coupang.com/vp/products/1" },
};
const popup = { id: "our-id", url: "chrome-extension://our-id/popup.html" };

beforeEach(() => {
  fakeBrowser.reset();
});

describe("서비스 워커가 메시지를 받는 조건 (docs/stack-v2.md 쿠팡 확장 절 E.3)", () => {
  it("우리 콘텐츠 스크립트가 쿠팡 탭에서 보낸 정해진 메시지면 서버를 부른다", async () => {
    const { deps } = setup();
    expect(
      await handleMessage({ type: "getShoppingView" }, coupangTab, deps),
    ).toMatchObject({ kind: "ready", opened: [] });
  });

  it.each([
    [
      "다른 확장",
      { id: "other-id", tab: { id: 7, url: "https://www.coupang.com/" } },
    ],
    [
      "쿠팡이 아닌 탭",
      {
        id: "our-id",
        tab: { id: 7, url: "https://www.coupang.com.evil.example/" },
      },
    ],
    [
      "탭 id가 없음",
      { id: "our-id", tab: { url: "https://www.coupang.com/" } },
    ],
    [
      "탭이 없고 우리 화면도 아님",
      { id: "our-id", url: "https://example.com/" },
    ],
  ])("%s → 무시하고 서버를 부르지 않는다", async (_, sender) => {
    const { deps, calls } = setup();
    expect(
      await handleMessage({ type: "getShoppingView" }, sender, deps),
    ).toBeNull();
    expect(calls).toEqual([]);
  });

  it("모양이 틀린 메시지 → 무시하고 서버를 부르지 않는다", async () => {
    const { deps, calls } = setup();
    expect(
      await handleMessage(
        { type: "fetch", url: "https://example.com" },
        coupangTab,
        deps,
      ),
    ).toBeNull();
    expect(calls).toEqual([]);
  });

  it("팝업은 지금 탭의 상태를 묻는 것만 된다. 장보기 읽기는 받지 않는다", async () => {
    const { deps, calls } = setup();
    expect(
      await handleMessage({ type: "getActiveTabStatus" }, popup, deps),
    ).toEqual({ status: "failed", tabId: 7 });
    expect(
      await handleMessage({ type: "getShoppingView" }, popup, deps),
    ).toBeNull();
    expect(calls).toEqual([]);
  });

  it("같은 작은 창을 탭으로 열어도(E2E) 우리 확장의 화면이다. 연결 메시지를 받는다 (design-v3 35.3)", async () => {
    const { deps } = setup();
    const popupInTab = {
      ...popup,
      tab: { id: 9, url: "chrome-extension://our-id/popup.html" },
    };
    expect(
      await handleMessage({ type: "getConnection" }, popupInTab, deps),
    ).toEqual({ connected: false, notice: null });
    expect(
      await handleMessage({ type: "getShoppingView" }, popupInTab, deps),
    ).toBeNull();
  });

  it("끼워 넣기 결과를 그 탭의 아이콘 상태로 넘긴다 (F2-28 6번)", async () => {
    const { deps } = setup();
    await handleMessage(
      { type: "reportMount", status: "failed" },
      coupangTab,
      deps,
    );
    expect(deps.setTabMountStatus).toHaveBeenCalledWith(7, "failed");
  });
});

describe("F2-28 7번: 쿠팡 안에서 화면을 옮겨도 상태와 목록이 남는다 (design-v2 20.2·20.8)", () => {
  it("펼침·보던 주·스크롤을 기억하고, 그 주의 마지막 장보기를 함께 준다", async () => {
    const { deps } = setup();
    expect(
      await handleMessage({ type: "getPanelState" }, coupangTab, deps),
    ).toEqual({
      ui: { expanded: false, weekStart: null, scrollTop: 0 },
      cached: null,
      notice: null,
    });

    await handleMessage({ type: "getShoppingView" }, coupangTab, deps);
    await handleMessage(
      { type: "setPanelState", patch: { expanded: true, scrollTop: 240 } },
      coupangTab,
      deps,
    );
    expect(
      await handleMessage({ type: "getPanelState" }, coupangTab, deps),
    ).toMatchObject({
      ui: { expanded: true, weekStart: null, scrollTop: 240 },
      cached: { kind: "ready", view: { weekStart: "2026-12-07" } },
    });

    await handleMessage(
      { type: "setPanelState", patch: { weekStart: "2026-11-30" } },
      coupangTab,
      deps,
    );
    expect(
      await handleMessage({ type: "getPanelState" }, coupangTab, deps),
    ).toMatchObject({ cached: null });
    await handleMessage(
      { type: "getShoppingView", weekStart: "2026-11-30" },
      coupangTab,
      deps,
    );
    expect(
      await handleMessage({ type: "getPanelState" }, coupangTab, deps),
    ).toMatchObject({
      cached: { view: { weekStart: "2026-11-30" } },
    });
  });

  it("읽기에 실패하면 기억한 목록을 지우지 않는다", async () => {
    const { deps } = setup();
    await handleMessage({ type: "getShoppingView" }, coupangTab, deps);
    const failing: HandleMessageDeps = {
      ...deps,
      fetch: async () => {
        throw new TypeError("Failed to fetch");
      },
    };
    expect(
      await handleMessage({ type: "getShoppingView" }, coupangTab, failing),
    ).toEqual({ kind: "unexpected" });
    expect(
      await handleMessage({ type: "getPanelState" }, coupangTab, deps),
    ).toMatchObject({
      cached: { view: { weekStart: "2026-12-07" } },
    });
  });
});

describe("F2-29: 품목을 누르면 지금 탭이 쿠팡 검색으로 옮겨 간다 (design-v2 20.4·20.5)", () => {
  const open = (ingredientId: number, collapse = false) => ({
    type: "openItem",
    weekStart: "2026-12-07",
    ingredientId,
    collapse,
  });

  it("서버가 준 검색 주소로 옮기고 열어봄을 남긴다. 주소는 서비스 워커가 기억한 장보기에서 찾는다", async () => {
    const { deps } = setup();
    await handleMessage({ type: "getShoppingView" }, coupangTab, deps);
    expect(await handleMessage(open(11), coupangTab, deps)).toEqual({
      kind: "opened",
    });
    expect(deps.navigateTab).toHaveBeenCalledWith(7, MOKSAL.coupangUrl);
    expect(
      await handleMessage({ type: "getShoppingView" }, coupangTab, deps),
    ).toMatchObject({ opened: [11] });
  });

  it("창이 ext.wideWidth보다 좁으면 옮긴 화면에서 접혀 있게 한다 (20.2)", async () => {
    const { deps } = setup();
    await handleMessage(
      { type: "setPanelState", patch: { expanded: true } },
      coupangTab,
      deps,
    );
    await handleMessage({ type: "getShoppingView" }, coupangTab, deps);
    await handleMessage(open(11, true), coupangTab, deps);
    expect(
      await handleMessage({ type: "getPanelState" }, coupangTab, deps),
    ).toMatchObject({ ui: { expanded: false } });
  });

  it("넓은 창이면 펼친 채 둔다", async () => {
    const { deps } = setup();
    await handleMessage(
      { type: "setPanelState", patch: { expanded: true } },
      coupangTab,
      deps,
    );
    await handleMessage({ type: "getShoppingView" }, coupangTab, deps);
    await handleMessage(open(11, false), coupangTab, deps);
    expect(
      await handleMessage({ type: "getPanelState" }, coupangTab, deps),
    ).toMatchObject({ ui: { expanded: true } });
  });

  it("주소가 쿠팡이 아니면 옮기지 않고 결과 알림을 남긴다 (20.7)", async () => {
    const { deps } = setup();
    await handleMessage({ type: "getShoppingView" }, coupangTab, deps);
    expect(await handleMessage(open(12), coupangTab, deps)).toEqual({
      kind: "not_coupang",
      notice: { kind: "not_coupang", itemName: "이상한 품목" },
    });
    expect(deps.navigateTab).not.toHaveBeenCalled();
  });

  it("기억한 장보기에 없는 품목·주는 옮기지 않는다", async () => {
    const { deps } = setup();
    expect(await handleMessage(open(11), coupangTab, deps)).toEqual({
      kind: "unknown_item",
    });
    await handleMessage({ type: "getShoppingView" }, coupangTab, deps);
    expect(await handleMessage(open(999), coupangTab, deps)).toEqual({
      kind: "unknown_item",
    });
    expect(deps.navigateTab).not.toHaveBeenCalled();
  });

  it("열어봄은 한국 날짜(서버의 오늘)가 바뀌면 모두 지워진다 (20.5)", async () => {
    const sunday = setup("2026-12-06");
    await handleMessage({ type: "getShoppingView" }, coupangTab, sunday.deps);
    await handleMessage(open(11), coupangTab, sunday.deps);
    const monday = setup("2026-12-07");
    expect(
      await handleMessage({ type: "getShoppingView" }, coupangTab, monday.deps),
    ).toMatchObject({ opened: [] });
  });
});

describe("결과 알림은 생긴 화면과 그 다음 화면까지 보이고 그 다음 옮김에서 사라진다 (design-v2 20.7)", () => {
  it("남은 횟수", async () => {
    const { deps } = setup();
    await handleMessage({ type: "getShoppingView" }, coupangTab, deps);
    await handleMessage(
      {
        type: "openItem",
        weekStart: "2026-12-07",
        ingredientId: 12,
        collapse: false,
      },
      coupangTab,
      deps,
    );
    // 다음 화면
    expect(
      await handleMessage({ type: "getPanelState" }, coupangTab, deps),
    ).toMatchObject({ notice: { kind: "not_coupang" } });
    // 그 다음 화면
    expect(
      await handleMessage({ type: "getPanelState" }, coupangTab, deps),
    ).toMatchObject({ notice: null });
  });

  it("닫으면 사라진다. 다른 품목을 열어도 사라진다", async () => {
    const { deps } = setup();
    await handleMessage({ type: "getShoppingView" }, coupangTab, deps);
    await handleMessage(
      {
        type: "openItem",
        weekStart: "2026-12-07",
        ingredientId: 12,
        collapse: false,
      },
      coupangTab,
      deps,
    );
    await handleMessage({ type: "closeNotice" }, coupangTab, deps);
    expect(
      await handleMessage({ type: "getPanelState" }, coupangTab, deps),
    ).toMatchObject({ notice: null });

    await handleMessage(
      {
        type: "openItem",
        weekStart: "2026-12-07",
        ingredientId: 12,
        collapse: false,
      },
      coupangTab,
      deps,
    );
    await handleMessage(
      {
        type: "openItem",
        weekStart: "2026-12-07",
        ingredientId: 11,
        collapse: false,
      },
      coupangTab,
      deps,
    );
    expect(
      await handleMessage({ type: "getPanelState" }, coupangTab, deps),
    ).toMatchObject({ notice: null });
  });
});

describe("F2-38: 상품 저장·지우기는 메시지를 보낸 탭의 주소로 (design-v2 20.6, Q-EXT4)", () => {
  function setupWithProductApi(
    saveReply: unknown,
    removeReply: unknown = { ok: true },
  ) {
    const base = setup();
    const calls: { method: string; path: string; body: unknown }[] = [];
    const innerFetch = base.deps.fetch;
    const deps: HandleMessageDeps = {
      ...base.deps,
      fetch: async (input, init) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith("/coupang-product")) {
          calls.push({
            method: init?.method ?? "GET",
            path,
            body:
              init?.body === undefined
                ? undefined
                : JSON.parse(String(init.body)),
          });
          const reply = init?.method === "DELETE" ? removeReply : saveReply;
          return new Response(JSON.stringify(reply), {
            headers: { "Content-Type": "application/json" },
          });
        }
        return innerFetch(input, init);
      },
    };
    return { deps, calls };
  }
  const productTab = {
    id: "our-id",
    tab: {
      id: 7,
      url: "https://www.coupang.com/vp/products/7335597976?itemId=18803396809&vendorItemId=85944620455&rank=2",
    },
  };

  it("탭 주소와 1개의 양을 PUT으로 보내고, 성공하면 결과 알림을 남긴다", async () => {
    const { deps, calls } = setupWithProductApi({
      ok: true,
      product: { url: "x", unitAmount: 500 },
    });
    await handleMessage({ type: "getShoppingView" }, productTab, deps);
    expect(
      await handleMessage(
        {
          type: "saveProduct",
          weekStart: "2026-12-07",
          ingredientId: 11,
          unitAmount: 500,
        },
        productTab,
        deps,
      ),
    ).toEqual({ kind: "saved" });
    expect(calls).toEqual([
      {
        method: "PUT",
        path: "/api/ingredients/11/coupang-product",
        body: { url: productTab.tab.url, unitAmount: 500 },
      },
    ]);
    expect(
      await handleMessage({ type: "getPanelState" }, productTab, deps),
    ).toMatchObject({
      notice: { kind: "product_saved", itemName: "목살" },
    });
  });

  it.each([
    [
      { ok: false, reason: "invalid_product_url" },
      { kind: "rejected", reason: "invalid_product_url" },
    ],
    [
      { ok: false, reason: "invalid_unit_amount" },
      { kind: "rejected", reason: "invalid_unit_amount" },
    ],
    [{ ok: false, reason: "unknown_ingredient" }, { kind: "unexpected" }],
    [{ ok: false, reason: "who_knows" }, { kind: "unexpected" }],
  ])("거절 %j → %j", async (reply, expected) => {
    const { deps } = setupWithProductApi(reply);
    await handleMessage({ type: "getShoppingView" }, productTab, deps);
    expect(
      await handleMessage(
        {
          type: "saveProduct",
          weekStart: "2026-12-07",
          ingredientId: 11,
          unitAmount: 500,
        },
        productTab,
        deps,
      ),
    ).toEqual(expected);
  });

  it("지우기는 DELETE, 성공하면 결과 알림", async () => {
    const { deps, calls } = setupWithProductApi({ ok: true });
    await handleMessage({ type: "getShoppingView" }, productTab, deps);
    expect(
      await handleMessage(
        { type: "removeProduct", weekStart: "2026-12-07", ingredientId: 11 },
        productTab,
        deps,
      ),
    ).toEqual({ kind: "removed" });
    expect(calls).toEqual([
      {
        method: "DELETE",
        path: "/api/ingredients/11/coupang-product",
        body: undefined,
      },
    ]);
    expect(
      await handleMessage({ type: "getPanelState" }, productTab, deps),
    ).toMatchObject({
      notice: { kind: "product_removed", itemName: "목살" },
    });
  });

  it("기억한 장보기에 없는 품목은 서버를 부르지 않는다", async () => {
    const { deps, calls } = setupWithProductApi({ ok: true, product: {} });
    expect(
      await handleMessage(
        {
          type: "saveProduct",
          weekStart: "2026-12-07",
          ingredientId: 11,
          unitAmount: 500,
        },
        productTab,
        deps,
      ),
    ).toEqual({ kind: "unexpected" });
    expect(calls).toEqual([]);
  });
});

describe("F2-39: 저장한 상품 화면 열고 수량 채우기 (design-v2 20.7, Q-EXT3)", () => {
  const SAVED_URL =
    "https://www.coupang.com/vp/products/7335597976?itemId=18803396809&vendorItemId=85944620455";
  const savedMoksal = {
    ...MOKSAL,
    coupangProduct: { url: SAVED_URL, unitAmount: 500, fillQuantity: 1 },
  };
  const savedPowder = {
    ...shoppingItem(30, "단백질 파우더"),
    kind: "stock_check" as const,
    unit: "스쿱" as const,
    coupangProduct: {
      url: "https://www.coupang.com/vp/products/555",
      unitAmount: 30,
      fillQuantity: null,
    },
  };

  function setupSaved() {
    const api = fakeApi({
      "/api/today": json({
        ok: true,
        today: "2026-12-06",
        weekStart: "2026-11-30",
      }),
      "/api/weeks/2026-12-07/shopping-list": json({
        ok: true,
        view: shoppingView("2026-12-07", 1, true, [
          savedMoksal,
          savedPowder,
        ] as never[]),
      }),
    });
    const deps: HandleMessageDeps = {
      ...api.deps,
      extensionId: "our-id",
      setTabMountStatus: vi.fn(async () => {}),
      getActiveTabStatus: vi.fn(async () => ({
        status: "failed" as const,
        tabId: 7,
      })),
      navigateTab: vi.fn(async () => {}),
      now: () => clock.now,
      random: () => 0.5,
    };
    return deps;
  }
  const searchTab = {
    id: "our-id",
    tab: { id: 7, url: "https://www.coupang.com/np/search?q=x" },
  };
  const productTabWith = (url: string, id = 7) => ({
    id: "our-id",
    tab: { id, url },
  });
  const open = (ingredientId: number, type = "openItem") => ({
    type,
    weekStart: "2026-12-07",
    ingredientId,
    collapse: false,
  });

  it("1번: 저장한 상품 화면으로 옮기고, 그 탭에서 한 번만 수량 1을 채우게 한다", async () => {
    const deps = setupSaved();
    await handleMessage({ type: "getShoppingView" }, searchTab, deps);
    expect(await handleMessage(open(11), searchTab, deps)).toEqual({
      kind: "opened",
    });
    expect(deps.navigateTab).toHaveBeenCalledWith(7, SAVED_URL);

    // 새 화면 (쿠팡이 추적 값을 붙여도 같은 상품)
    const arrived = productTabWith(`${SAVED_URL}&sourceType=x`);
    expect(
      await handleMessage({ type: "takePendingFill" }, arrived, deps),
    ).toEqual({ kind: "fill", quantity: 1 });
    expect(
      await handleMessage(
        { type: "reportFill", result: "filled" },
        arrived,
        deps,
      ),
    ).toEqual({
      notice: { kind: "fill_done", itemName: "목살", quantity: 1 },
    });
    // 6번: 새로 고침·화면 안 이동에서는 다시 채우지 않는다
    expect(
      await handleMessage({ type: "takePendingFill" }, arrived, deps),
    ).toEqual({ kind: "none" });
  });

  it("6번: 다른 탭(심바가 직접 연 화면)은 채우지 않는다", async () => {
    const deps = setupSaved();
    await handleMessage({ type: "getShoppingView" }, searchTab, deps);
    await handleMessage(open(11), searchTab, deps);
    expect(
      await handleMessage(
        { type: "takePendingFill" },
        productTabWith(SAVED_URL, 8),
        deps,
      ),
    ).toEqual({ kind: "none" });
  });

  it.each([
    ["not_found", "fill_not_found"],
    ["mismatch", "fill_mismatch"],
  ] as const)(
    "3번: 채우기 결과 %s → 알림 %s (넣을 수량과 함께)",
    async (result, kind) => {
      const deps = setupSaved();
      await handleMessage({ type: "getShoppingView" }, searchTab, deps);
      await handleMessage(open(11), searchTab, deps);
      const arrived = productTabWith(SAVED_URL);
      await handleMessage({ type: "takePendingFill" }, arrived, deps);
      expect(
        await handleMessage({ type: "reportFill", result }, arrived, deps),
      ).toEqual({
        notice: { kind, itemName: "목살", quantity: 1 },
      });
    },
  );

  it('3번: 옮긴 뒤 탭 주소가 저장한 상품이 아니면(쿠팡이 넘김) 채우지 않고 "열리지 않음" 알림', async () => {
    const deps = setupSaved();
    await handleMessage({ type: "getShoppingView" }, searchTab, deps);
    await handleMessage(open(11), searchTab, deps);
    expect(
      await handleMessage(
        { type: "takePendingFill" },
        productTabWith("https://www.coupang.com/"),
        deps,
      ),
    ).toEqual({
      kind: "notice",
      notice: {
        kind: "product_not_opened",
        itemName: "목살",
        ingredientId: 11,
      },
    });
  });

  it('채울 일을 30초 안에 받아 가지 않으면 "채우지 못했습니다"', async () => {
    const deps = setupSaved();
    await handleMessage({ type: "getShoppingView" }, searchTab, deps);
    await handleMessage(open(11), searchTab, deps);
    clock.now += 31_000;
    expect(
      await handleMessage(
        { type: "takePendingFill" },
        productTabWith(SAVED_URL),
        deps,
      ),
    ).toEqual({
      kind: "notice",
      notice: { kind: "fill_failed", itemName: "목살", quantity: 1 },
    });
  });

  it("4번: 상시 재고 품목의 저장한 상품은 상품 화면만 연다 (채울 일 없음)", async () => {
    const deps = setupSaved();
    await handleMessage({ type: "getShoppingView" }, searchTab, deps);
    await handleMessage(open(30), searchTab, deps);
    expect(deps.navigateTab).toHaveBeenCalledWith(
      7,
      "https://www.coupang.com/vp/products/555",
    );
    expect(
      await handleMessage(
        { type: "takePendingFill" },
        productTabWith("https://www.coupang.com/vp/products/555"),
        deps,
      ),
    ).toEqual({
      kind: "none",
    });
  });

  it('"…" > 쿠팡에서 검색은 저장한 상품이 있어도 검색을 열고 채우지 않는다', async () => {
    const deps = setupSaved();
    await handleMessage({ type: "getShoppingView" }, searchTab, deps);
    await handleMessage(open(11, "openSearch"), searchTab, deps);
    expect(deps.navigateTab).toHaveBeenCalledWith(7, MOKSAL.coupangUrl);
    expect(
      await handleMessage({ type: "takePendingFill" }, searchTab, deps),
    ).toEqual({ kind: "none" });
  });

  it("다른 품목을 누르면 앞의 채울 일은 버린다", async () => {
    const deps = setupSaved();
    await handleMessage({ type: "getShoppingView" }, searchTab, deps);
    await handleMessage(open(11), searchTab, deps);
    await handleMessage(open(30), searchTab, deps);
    expect(
      await handleMessage(
        { type: "takePendingFill" },
        productTabWith(SAVED_URL),
        deps,
      ),
    ).toEqual({ kind: "none" });
  });
});
