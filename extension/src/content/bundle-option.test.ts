import { describe, expect, it } from "vitest";
import {
  type BundleOption,
  bundleOf,
  bundleUnitsFor,
  planBundle,
} from "./bundle-option.ts";

/**
 * 묶음 옵션 고르기 (decisions.md 2026-11-30 "묶음 옵션"·"묶음 옵션 규칙 보강" 행).
 * 화면에서 누르고 다시 읽는 것은 e2e/f2-41.e2e.ts
 */

function options(
  sizes: number[],
  selected: number,
  unit: "개" | "모" = "개",
): BundleOption[] {
  return sizes.map((size) => ({
    element: {} as HTMLElement,
    size,
    unit,
    selected: size === selected,
    prefix: null,
  }));
}

describe("묶음 옵션 이름", () => {
  it.each([
    ["1개", ["개"], { size: 1, unit: "개" }],
    ["6개", ["개"], { size: 6, unit: "개" }],
    [" 2 개\n", ["개"], { size: 2, unit: "개" }],
    ["4 개​", ["개"], { size: 4, unit: "개" }],
    ["2모", ["모", "개"], { size: 2, unit: "모" }],
    ["2개", ["모", "개"], { size: 2, unit: "개" }],
    ["1kg × 4개", ["개"], { size: 4, unit: "개" }],
    ["2모", ["개"], null],
    ["1kg", ["개"], null],
    ["200g", ["개"], null],
    ["2개입", ["개"], null],
    ["1개당 1,290원", ["개"], null],
    ["", ["개"], null],
    ["0개", ["개"], null],
  ] as const)("%j (%j) → %j", (name, units, bundle) => {
    expect(bundleOf(name, units)).toEqual(bundle);
  });

  it("찾는 단위는 품목 단위와 개", () => {
    expect(bundleUnitsFor("모")).toEqual(["모", "개"]);
    expect(bundleUnitsFor("개")).toEqual(["개"]);
  });
});

describe("필요한 수량 n에 맞는 계획: n을 나누어떨어지게 하는 가장 큰 묶음 k, 수량 n/k", () => {
  it("등심 4개, 1·2·3·4·6개 → 4개 × 1", () => {
    expect(planBundle(options([1, 2, 3, 4, 6], 1), 4)).toEqual({
      kind: "select",
      bundle: { size: 4, unit: "개" },
      fill: 1,
    });
  });

  it("두부 4모, 1·2모 → 2모 × 2", () => {
    expect(planBundle(options([1, 2], 1, "모"), 4)).toEqual({
      kind: "select",
      bundle: { size: 2, unit: "모" },
      fill: 2,
    });
  });

  it("5개, 1·2·3·4·6개 → 1개 × 5 (1단위 옵션)", () => {
    expect(planBundle(options([1, 2, 3, 4, 6], 1), 5)).toEqual({
      kind: "select",
      bundle: { size: 1, unit: "개" },
      fill: 5,
    });
  });

  it("나누어떨어지는 묶음이 없고 1단위도 없으면: 골라진 것이 없으면 지금처럼 수량 n, 다른 묶음이 골라져 있으면 멈춘다", () => {
    expect(planBundle(options([2, 4], 0), 5)).toEqual({
      kind: "none",
      fill: 5,
    });
    expect(planBundle(options([2, 4], 2), 5)).toEqual({
      kind: "unsure",
      bundle: { size: 1, unit: "개" },
    });
  });

  it("묶음 옵션이 없으면 지금처럼 수량 n", () => {
    expect(planBundle([], 3)).toEqual({ kind: "none", fill: 3 });
  });

  it("같은 크기의 묶음이 둘이면 그 크기는 쓰지 않는다", () => {
    expect(planBundle(options([1, 2, 2], 1), 4)).toEqual({
      kind: "select",
      bundle: { size: 1, unit: "개" },
      fill: 4,
    });
  });
});
