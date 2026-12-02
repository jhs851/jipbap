import { describe, expect, it } from "vitest";
import {
  formatPurchase,
  formatWeekLabel,
  formatWeekLine,
  formatWeekRange,
  searchQueryOf,
} from "./shopping-format.ts";

// 앱 장보기 탭(mobile/src/shopping/shopping-format.ts, docs/design-v2.md 1.13·3.3)과 같은 표기인지 본다 (F2-28 2번).
describe("F2-28 2번: 구매량 표기가 앱 장보기 탭과 같다", () => {
  it.each([
    [{ amount: 510, packs: null }, "g", "510 g"],
    [{ amount: 1050, packs: null }, "g", "1,050 g"],
    [{ amount: 4, packs: null }, "모", "4모"],
    // v3 ml: g처럼 띄우고 리터로 바꾸지 않는다 (design-v3 41.4)
    [{ amount: 90, packs: null }, "ml", "90 ml"],
    [{ amount: 1000, packs: null }, "ml", "1,000 ml"],
    [{ amount: 3.5, packs: null }, "모", "3.5모"],
    [{ amount: 20, packs: [{ size: 10, count: 2 }] }, "개", "10구 2판"],
    [
      {
        amount: 25,
        packs: [
          { size: 10, count: 1 },
          { size: 15, count: 1 },
        ],
      },
      "개",
      "10구 1판 + 15구 1판",
    ],
  ] as const)("%j %s → %s", (purchase, unit, expected) => {
    expect(formatPurchase(purchase, unit)).toBe(expected);
  });

  it.each([
    [0, "이번 주"],
    [1, "다음 주"],
    [-1, "지난주"],
    [2, "2주 뒤"],
    [-3, "3주 전"],
  ])("주 라벨 %i → %s", (weeks, label) => {
    expect(formatWeekLabel(weeks)).toBe(label);
  });
});

describe("design-v2 20.3 2번: 주 줄", () => {
  it("날짜 범위, 해가 바뀌면 양쪽에 연도 (1.13)", () => {
    expect(formatWeekRange("2026-12-07", "2026-12-06")).toBe(
      "12.7(월) ~ 12.13(일)",
    );
    expect(formatWeekRange("2026-12-28", "2026-12-06")).toBe(
      "2026.12.28(월) ~ 2027.1.3(일)",
    );
  });

  const base = {
    weekStart: "2026-12-07",
    today: "2026-12-06",
    weeksFromToday: 1,
  } as const;
  it.each([
    [
      { ...base, period: "future", list: { categories: [] } },
      "다음 주 · 12.7(월) ~ 12.13(일) · 확정됨",
    ],
    [
      { ...base, period: "future", list: null },
      "다음 주 · 12.7(월) ~ 12.13(일)",
    ],
    [
      {
        weekStart: "2026-11-23",
        today: "2026-12-06",
        weeksFromToday: -2,
        period: "past",
        list: { categories: [] },
      },
      "2주 전 · 11.23(월) ~ 11.29(일) · 확정됨 · 보기 전용",
    ],
  ] as const)("%j", (view, line) => {
    expect(formatWeekLine(view)).toBe(line);
  });
});

describe("design-v2 20.4: 둘째 줄의 검색어", () => {
  it("서버가 만든 쿠팡 검색 주소의 q 값 (B2-25 무게 포함)", () => {
    expect(
      searchQueryOf(
        "https://www.coupang.com/np/search?q=%EB%8F%BC%EC%A7%80%20%EB%AA%A9%EC%82%B4%20%EA%B5%AC%EC%9D%B4%EC%9A%A9%20500g",
      ),
    ).toBe("돼지 목살 구이용 500g");
    expect(searchQueryOf("not a url")).toBe("");
  });
});
