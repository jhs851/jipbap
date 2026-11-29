import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeBrowser } from "wxt/testing/fake-browser";
import { type HandleMessageDeps, handleMessage } from "./handle-message.ts";
import { fakeApi, json, shoppingView } from "./testing/fake-api.ts";

function setup() {
  const api = fakeApi({
    "/api/today": json({
      ok: true,
      today: "2026-12-06",
      weekStart: "2026-11-30",
    }),
    "/api/weeks/2026-12-07/shopping-list": json({
      ok: true,
      view: shoppingView("2026-12-07", 1, true),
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
    getActiveTabStatus: vi.fn(async () => "failed" as const),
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
    ).toMatchObject({ kind: "ready" });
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
    ).toBe("failed");
    expect(
      await handleMessage({ type: "getShoppingView" }, popup, deps),
    ).toBeNull();
    expect(calls).toEqual([]);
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

    // 주를 넘기면 그 주의 기억(아직 없음)을 준다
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
