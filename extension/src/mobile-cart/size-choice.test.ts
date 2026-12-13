import { describe, expect, it } from "vitest";
import { chooseSizes } from "./size-choice.ts";

// F3-44 3·6·8·10·11번, api-v3 10.10 "부르는 쪽 몫", tickets-v3 묶음 라 계산 예
const tabs = (sizes: (number | null)[], selected: number | null) =>
  sizes.map((size) => ({ size, selected: size === selected }));

describe("크기 고르기 부르는 쪽 몫", () => {
  it.each([
    ["가", [200, 500, 1000], 200, 5, [{ size: 1000, count: 1 }]],
    [
      "나",
      [200, 500, 1000],
      200,
      6,
      [
        { size: 1000, count: 1 },
        { size: 200, count: 1 },
      ],
    ],
    [
      "라",
      [200, 500],
      200,
      7,
      [
        { size: 500, count: 2 },
        { size: 200, count: 2 },
      ],
    ],
    ["마 (C-21로 3)", [200, 500, 1000], 200, 3, [{ size: 200, count: 3 }]],
    ["아", [500, 1000, 1800], 500, 2, [{ size: 1000, count: 1 }]],
    ["자", [10, 15, 30], 15, 2, [{ size: 30, count: 1 }]],
    [
      "차",
      [10, 15, 30],
      15,
      3,
      [
        { size: 30, count: 1 },
        { size: 15, count: 1 },
      ],
    ],
  ] as const)("계산 예 %s", (_, sizes, unitAmount, count, plan) => {
    expect(
      chooseSizes(tabs([...sizes], unitAmount), { count, unitAmount }, "tab"),
    ).toEqual({ kind: "sizes", plan, from: "tab" });
  });

  it("계산 예 타: 1개의 양(190)과 같은 탭이 없으면 크기를 고르지 못함", () => {
    expect(
      chooseSizes(tabs([200, 1000], 200), { count: 5, unitAmount: 190 }, "tab"),
    ).toEqual({ kind: "unsure" });
  });

  it("계산 예 파: 탭 줄이 없으면 열린 화면 그대로, 표시 없음", () => {
    expect(chooseSizes([], { count: 5, unitAmount: 200 }, "tab")).toEqual({
      kind: "plain",
    });
  });

  it("탭 줄은 있는데 읽을 수 있는 탭이 없으면 크기를 고르지 못함", () => {
    expect(
      chooseSizes(
        tabs([null, null], null),
        { count: 5, unitAmount: 200 },
        "tab",
      ),
    ).toEqual({ kind: "unsure" });
  });

  it("저장한 크기의 탭이 골라져 있지 않으면 크기를 고르지 못함 (⑪)", () => {
    expect(
      chooseSizes(
        tabs([200, 1000], 1000),
        { count: 5, unitAmount: 200 },
        "tab",
      ),
    ).toEqual({ kind: "unsure" });
  });

  it("저장한 크기의 탭이 둘이면 크기를 고르지 못함", () => {
    expect(
      chooseSizes(
        [
          { size: 200, selected: true },
          { size: 200, selected: false },
          { size: 1000, selected: false },
        ],
        { count: 5, unitAmount: 200 },
        "tab",
      ),
    ).toEqual({ kind: "unsure" });
  });

  it("담을 개수 0(이번에 뺌)·분량 없는 살 것은 탭을 보지 않는다", () => {
    expect(
      chooseSizes(tabs([200, 1000], 200), { count: 0, unitAmount: 200 }, "tab"),
    ).toEqual({ kind: "plain" });
    expect(
      chooseSizes(
        tabs([200, 1000], 200),
        { count: 3, unitAmount: null },
        "tab",
      ),
    ).toEqual({ kind: "plain" });
  });

  it("F3-62: 옵션 표의 크기 줄도 같은 셈이고, 고르는 곳(from)만 실려 간다 — 계산 예 자·차", () => {
    expect(
      chooseSizes(tabs([15, 30, 60], 15), { count: 2, unitAmount: 15 }, "row"),
    ).toEqual({ kind: "sizes", plan: [{ size: 30, count: 1 }], from: "row" });
    expect(
      chooseSizes(tabs([15, 30, 60], 15), { count: 3, unitAmount: 15 }, "row"),
    ).toEqual({
      kind: "sizes",
      plan: [
        { size: 30, count: 1 },
        { size: 15, count: 1 },
      ],
      from: "row",
    });
    expect(
      chooseSizes(tabs([15, 30, 60], 15), { count: 1, unitAmount: 15 }, "row"),
    ).toEqual({ kind: "sizes", plan: [{ size: 15, count: 1 }], from: "row" });
    // 저장한 크기 줄이 골라져 있지 않으면 탭과 같이 크기를 고르지 못함
    expect(
      chooseSizes(tabs([15, 30, 60], 30), { count: 2, unitAmount: 15 }, "row"),
    ).toEqual({ kind: "unsure" });
  });
});
