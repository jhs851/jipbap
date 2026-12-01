import { describe, expect, it } from "vitest";
import {
  isTabMessage,
  parseContentMessage,
  parsePopupMessage,
} from "./messages.ts";

describe("서비스 워커가 받는 메시지 (docs/stack-v2.md 쿠팡 확장 절 E.3)", () => {
  it.each([
    [{ type: "getShoppingView" }, { type: "getShoppingView" }],
    [
      { type: "getShoppingView", weekStart: "2026-12-07" },
      { type: "getShoppingView", weekStart: "2026-12-07" },
    ],
    [{ type: "getPanelState" }, { type: "getPanelState" }],
    [
      { type: "startCartRun", weekStart: "2026-12-07", ingredientIds: [3, 1] },
      { type: "startCartRun", weekStart: "2026-12-07", ingredientIds: [3, 1] },
    ],
    [{ type: "takeCartStep" }, { type: "takeCartStep" }],
    [
      { type: "beginCartClick", bundle: null },
      { type: "beginCartClick", bundle: null },
    ],
    [
      { type: "reportCartStep", result: "unconfirmed", bundle: null },
      { type: "reportCartStep", result: "unconfirmed", bundle: null },
    ],
    [{ type: "stopCartRun", extra: 1 }, { type: "stopCartRun" }],
    [
      {
        type: "setPanelState",
        patch: { expanded: true, weekStart: null, scrollTop: 120 },
      },
      {
        type: "setPanelState",
        patch: { expanded: true, weekStart: null, scrollTop: 120 },
      },
    ],
    [
      { type: "reportMount", status: "failed" },
      { type: "reportMount", status: "failed" },
    ],
    [
      {
        type: "openItem",
        weekStart: "2026-12-07",
        ingredientId: 11,
        collapse: true,
      },
      {
        type: "openItem",
        weekStart: "2026-12-07",
        ingredientId: 11,
        collapse: true,
      },
    ],
    [{ type: "closeNotice" }, { type: "closeNotice" }],
    [
      {
        type: "openSearch",
        weekStart: "2026-12-07",
        ingredientId: 11,
        collapse: false,
      },
      {
        type: "openSearch",
        weekStart: "2026-12-07",
        ingredientId: 11,
        collapse: false,
      },
    ],
    [
      {
        type: "saveProduct",
        weekStart: "2026-12-07",
        ingredientId: 11,
        unitAmount: 500,
      },
      {
        type: "saveProduct",
        weekStart: "2026-12-07",
        ingredientId: 11,
        unitAmount: 500,
      },
    ],
    [
      {
        type: "saveProduct",
        weekStart: "2026-12-07",
        ingredientId: 40,
        unitAmount: null,
      },
      {
        type: "saveProduct",
        weekStart: "2026-12-07",
        ingredientId: 40,
        unitAmount: null,
      },
    ],
    [
      { type: "removeProduct", weekStart: "2026-12-07", ingredientId: 11 },
      { type: "removeProduct", weekStart: "2026-12-07", ingredientId: 11 },
    ],
  ])("정해진 모양 %j", (value, expected) => {
    expect(parseContentMessage(value)).toEqual(expected);
  });

  it.each([
    ["객체가 아님", "getShoppingView"],
    ["null", null],
    ["모르는 종류", { type: "fetchUrl", url: "https://example.com" }],
    ["주 모양이 틀림", { type: "getShoppingView", weekStart: "../../api/x" }],
    ["주가 문자열이 아님", { type: "getShoppingView", weekStart: 20261207 }],
    ["모르는 상태 칸", { type: "setPanelState", patch: { url: "x" } }],
    [
      "펼침이 불리언이 아님",
      { type: "setPanelState", patch: { expanded: "yes" } },
    ],
    ["스크롤이 음수", { type: "setPanelState", patch: { scrollTop: -1 } }],
    ["모르는 끼워 넣기 결과", { type: "reportMount", status: "great" }],
    [
      "품목을 주소로 열기",
      {
        type: "openItem",
        url: "https://example.com",
        weekStart: "2026-12-07",
        ingredientId: 1,
        collapse: false,
      },
    ],
    [
      "품목 번호가 0",
      {
        type: "openItem",
        weekStart: "2026-12-07",
        ingredientId: 0,
        collapse: false,
      },
    ],
    [
      "품목 번호가 소수",
      {
        type: "openItem",
        weekStart: "2026-12-07",
        ingredientId: 1.5,
        collapse: false,
      },
    ],
    [
      "접기가 빠짐",
      { type: "openItem", weekStart: "2026-12-07", ingredientId: 1 },
    ],
  ])("%s → 무시한다", (_, value) => {
    expect(parseContentMessage(value)).toBeNull();
  });

  it.each([
    [
      "빈 품목",
      { type: "startCartRun", weekStart: "2026-12-07", ingredientIds: [] },
    ],
    [
      "같은 품목 두 번",
      { type: "startCartRun", weekStart: "2026-12-07", ingredientIds: [1, 1] },
    ],
    [
      "주소를 끼워 보냄",
      {
        type: "startCartRun",
        weekStart: "2026-12-07",
        ingredientIds: [1],
        url: "https://example.com",
      },
    ],
    [
      "모르는 결과",
      { type: "reportCartStep", result: "clicked_buy_now", bundle: null },
    ],
    ["묶음 칸이 없음", { type: "reportCartStep", result: "added" }],
    ["묶음이 숫자뿐", { type: "beginCartClick", bundle: 2 }],
    [
      "묶음 크기 0",
      { type: "beginCartClick", bundle: { size: 0, unit: "개" } },
    ],
    [
      "모르는 단위",
      { type: "beginBundleSelect", bundle: { size: 2, unit: "kg" } },
    ],
  ])("모두 담기 메시지가 틀리면 받지 않는다: %s", (_, message) => {
    expect(parseContentMessage(message)).toBeNull();
  });

  it("팝업 메시지와 탭 메시지", () => {
    expect(parsePopupMessage({ type: "getActiveTabStatus" })).toEqual({
      type: "getActiveTabStatus",
    });
    expect(parsePopupMessage({ type: "getShoppingView" })).toBeNull();
    expect(isTabMessage({ type: "toggleExpanded" })).toBe(true);
    expect(isTabMessage({ type: "connectionChanged" })).toBe(true);
    expect(isTabMessage({ type: "other" })).toBe(false);
  });

  it.each([parseContentMessage, parsePopupMessage])(
    "연결 메시지는 판과 작은 창이 같이 보낸다 (design-v3 35.3·35.5)",
    (parse) => {
      expect(parse({ type: "getConnection" })).toEqual({
        type: "getConnection",
      });
      expect(parse({ type: "pair", code: "48210937" })).toEqual({
        type: "pair",
        code: "48210937",
      });
      expect(parse({ type: "unpair" })).toEqual({ type: "unpair" });
      expect(parse({ type: "closeConnectionNotice" })).toEqual({
        type: "closeConnectionNotice",
      });
    },
  );

  it.each([
    ["숫자 7개", { type: "pair", code: "4821093" }],
    ["띄어쓰기", { type: "pair", code: "4821 0937" }],
    ["숫자가 아님", { type: "pair", code: 48210937 }],
    ["다른 칸", { type: "pair", code: "48210937", url: "https://x" }],
  ])("연결 코드가 틀리면 받지 않는다: %s", (_, message) => {
    expect(parseContentMessage(message)).toBeNull();
    expect(parsePopupMessage(message)).toBeNull();
  });
});
