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
  ])("%s → 무시한다", (_, value) => {
    expect(parseContentMessage(value)).toBeNull();
  });

  it("팝업 메시지와 탭 메시지", () => {
    expect(parsePopupMessage({ type: "getActiveTabStatus" })).toEqual({
      type: "getActiveTabStatus",
    });
    expect(parsePopupMessage({ type: "getShoppingView" })).toBeNull();
    expect(isTabMessage({ type: "toggleExpanded" })).toBe(true);
    expect(isTabMessage({ type: "other" })).toBe(false);
  });
});
