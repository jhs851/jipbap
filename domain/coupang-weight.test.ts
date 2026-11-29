import { describe, expect, it } from "vitest";
import {
  coupangQueryWithWeight,
  coupangWeightLabel,
  hasWeightInQuery,
} from "./coupang-weight.ts";

// B2-25 쿠팡 검색어에 그람 수 넣기 (v2 Q54~Q56, 2026-11-29 decisions.md 139행).

describe("B2-25 3번 (Q54·Q55): 필요량을 300g·500g·1kg 중 필요량의 90% 이상인 가장 작은 단계에 맞춘다", () => {
  it.each([
    [50, "300g"], // B2-25 9번: 가장 작은 단계
    [150, "300g"],
    [330, "300g"],
    [333, "300g"],
    [334, "500g"],
    [380, "500g"],
    [510, "500g"],
    [555, "500g"],
    [556, "1kg"],
    [1050, "1kg"],
    [1111, "1kg"],
    [1400, "1kg"],
    [5000, "1kg"],
  ])("%d g → %s", (needed, label) => {
    expect(coupangWeightLabel(needed)).toBe(label);
  });

  it("소수 필요량도 같은 규칙이다 (333.3 g의 90%는 300 g 이하)", () => {
    expect(coupangWeightLabel(333.3)).toBe("300g");
    expect(coupangWeightLabel(333.4)).toBe("500g");
  });
});

describe("B2-25 2번: 목살 510 g", () => {
  it('"돼지 목살 구이용"에 500g이 붙는다', () => {
    expect(
      coupangQueryWithWeight({
        query: "돼지 목살 구이용",
        ingredientName: "목살",
        item: { kind: "quantity", unit: "g", neededAmount: 510 },
      }),
    ).toBe("돼지 목살 구이용 500g");
  });

  it("검색어가 비어 있으면 재료 이름에 붙는다", () => {
    expect(
      coupangQueryWithWeight({
        query: " ",
        ingredientName: "등심",
        item: { kind: "quantity", unit: "g", neededAmount: 200 },
      }),
    ).toBe("등심 300g");
  });
});

describe("B2-25 4번 (Q56): g 단위 일반 품목만", () => {
  it.each([
    ["계란", "계란", "개", 21],
    ["두부", "두부", "모", 3.5],
    ["즉석 현미밥", "현미밥", "개", 9],
    ["양파", "양파", "개", 3],
    ["마늘", "마늘", "쪽", 20],
    ["숙주", "숙주", "봉", 2],
    ["단백질 파우더", "단백질 파우더", "스쿱", 10],
  ] as const)(
    "%s(%s, %s 단위 %d)는 검색어 그대로다",
    (query, name, unit, amount) => {
      expect(
        coupangQueryWithWeight({
          query,
          ingredientName: name,
          item: { kind: "quantity", unit, neededAmount: amount },
        }),
      ).toBe(query);
    },
  );

  it("상시 재고(재고 확인)는 그대로다", () => {
    expect(
      coupangQueryWithWeight({
        query: "김치",
        ingredientName: "김치",
        item: { kind: "stock_check" },
      }),
    ).toBe("김치");
  });
});

describe("B2-25 5번 (Q56): 검색어에 이미 무게가 있으면 붙이지 않는다", () => {
  it('"닭가슴살 1kg"은 540 g이 필요해도 그대로다', () => {
    expect(
      coupangQueryWithWeight({
        query: "닭가슴살 1kg",
        ingredientName: "닭가슴살",
        item: { kind: "quantity", unit: "g", neededAmount: 540 },
      }),
    ).toBe("닭가슴살 1kg");
  });

  it.each([
    ["닭가슴살 1kg", true],
    ["목살 500g", true],
    ["목살 500 g", true],
    ["연어 1.5kg", true],
    ["새우 300그램", true],
    ["소고기 2KG", true],
    ["돼지 목살 구이용", false],
    ["즉석 현미밥", false],
    ["계란 15구", false],
    ["G마켓 목살", false],
  ])("%s → 무게 있음 %s", (query, expected) => {
    expect(hasWeightInQuery(query)).toBe(expected);
  });
});
