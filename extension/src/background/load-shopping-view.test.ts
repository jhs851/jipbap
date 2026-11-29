import { describe, expect, it } from "vitest";
import { loadShoppingView } from "./load-shopping-view.ts";
import { fakeApi, json, shoppingView } from "./testing/fake-api.ts";

const today = json({ ok: true, today: "2026-12-06", weekStart: "2026-11-30" });
const thisWeek = "/api/weeks/2026-11-30/shopping-list";
const nextWeek = "/api/weeks/2026-12-07/shopping-list";

describe("F2-28 2번 · Q51: 처음 보여 주는 주", () => {
  it("다음 주가 확정돼 있으면 다음 주 (2026-12-06 일요일, 12-07 주 확정)", async () => {
    const { deps, calls } = fakeApi({
      "/api/today": today,
      [nextWeek]: json({ ok: true, view: shoppingView("2026-12-07", 1, true) }),
    });
    const result = await loadShoppingView(deps);
    expect(result).toMatchObject({
      kind: "ready",
      thisWeekStart: "2026-11-30",
      view: { weekStart: "2026-12-07" },
    });
    expect(calls.map((c) => c.path)).toEqual(["/api/today", nextWeek]);
  });

  it("다음 주에 확정된 식단이 없으면 이번 주", async () => {
    const { deps } = fakeApi({
      "/api/today": today,
      [nextWeek]: json({
        ok: true,
        view: shoppingView("2026-12-07", 1, false),
      }),
      [thisWeek]: json({ ok: true, view: shoppingView("2026-11-30", 0, true) }),
    });
    expect(await loadShoppingView(deps)).toMatchObject({
      kind: "ready",
      view: { weekStart: "2026-11-30" },
    });
  });

  it("둘 다 확정된 식단이 없으면 이번 주의 빈 목록 (F2-28 4번의 빈 화면)", async () => {
    const { deps } = fakeApi({
      "/api/today": today,
      [nextWeek]: json({
        ok: true,
        view: shoppingView("2026-12-07", 1, false),
      }),
      [thisWeek]: json({
        ok: true,
        view: shoppingView("2026-11-30", 0, false),
      }),
    });
    expect(await loadShoppingView(deps)).toMatchObject({
      kind: "ready",
      view: { weekStart: "2026-11-30", list: null },
    });
  });

  it("다음 주 읽기가 실패하면 이번 주로 넘어가지 않고 오류 (F2-28 4번의 서버 응답 실패)", async () => {
    const { deps, calls } = fakeApi({
      "/api/today": today,
      [nextWeek]: json({ ok: false, reason: "unexpected" }, 500),
      [thisWeek]: json({ ok: true, view: shoppingView("2026-11-30", 0, true) }),
    });
    expect(await loadShoppingView(deps)).toEqual({ kind: "unexpected" });
    expect(calls.map((c) => c.path)).not.toContain(thisWeek);
  });

  it("오늘을 못 읽으면 오류", async () => {
    const { deps } = fakeApi({ "/api/today": "network-error" });
    expect(await loadShoppingView(deps)).toEqual({ kind: "unexpected" });
  });

  it("주를 골랐으면(주 넘기기) 그 주만 읽는다. 확정된 식단이 없어도 다른 주로 바꾸지 않는다", async () => {
    const { deps, calls } = fakeApi({
      "/api/today": today,
      [thisWeek]: json({
        ok: true,
        view: shoppingView("2026-11-30", 0, false),
      }),
    });
    expect(await loadShoppingView(deps, "2026-11-30")).toMatchObject({
      kind: "ready",
      view: { weekStart: "2026-11-30", list: null },
    });
    expect(calls.map((c) => c.path)).toEqual(["/api/today", thisWeek]);
  });
});
