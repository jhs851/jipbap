import { describe, expect, it } from "vitest";
import {
  type BundleOption,
  bundleCountOf,
  planBundle,
} from "./bundle-option.ts";

/** 묶음 옵션 고르기 (decisions.md 2026-11-30 "묶음 옵션" 행). 화면에서 누르고 다시 읽는 것은 e2e/f2-41.e2e.ts */

function options(counts: number[], selected: number): BundleOption[] {
  return counts.map((count) => ({
    element: {} as HTMLElement,
    count,
    selected: count === selected,
  }));
}

describe("묶음 옵션 이름", () => {
  it.each([
    ["1개", 1],
    ["6개", 6],
    [" 2 개\n", 2],
    ["1kg", null],
    ["200g", null],
    ["2개입", null],
    ["1개당 1,290원", null],
    ["500g × 2개", null],
    ["", null],
    ["0개", null],
  ])("%j → %s", (name, count) => {
    expect(bundleCountOf(name)).toBe(count);
  });
});

describe("필요한 수량에 맞는 계획", () => {
  it("딱 맞는 n개가 있으면 그것을 고르고 수량 칸 1", () => {
    expect(planBundle(options([1, 2, 3, 4, 6], 1), 2)).toEqual({
      kind: "select",
      count: 2,
      fill: 1,
    });
    expect(planBundle(options([1, 2, 3, 4, 6], 1), 1)).toEqual({
      kind: "select",
      count: 1,
      fill: 1,
    });
  });

  it("딱 맞는 것이 없으면 지금처럼 수량 n (1개가 골라져 있음)", () => {
    expect(planBundle(options([1, 2, 3, 4, 6], 1), 5)).toEqual({
      kind: "none",
      fill: 5,
    });
  });

  it("묶음 옵션이 없으면 지금처럼 수량 n", () => {
    expect(planBundle([], 3)).toEqual({ kind: "none", fill: 3 });
  });

  it("딱 맞는 것이 없는데 다른 묶음이 골라져 있으면 1개를 골라 두고 수량 n, 1개도 없으면 멈춘다", () => {
    expect(planBundle(options([1, 2, 4], 2), 5)).toEqual({
      kind: "select",
      count: 1,
      fill: 5,
    });
    expect(planBundle(options([2, 4], 2), 5)).toEqual({ kind: "unsure" });
  });

  it("같은 이름의 묶음이 둘이면 그 개수는 없는 것으로 본다", () => {
    expect(planBundle(options([1, 2, 2], 1), 2)).toEqual({
      kind: "none",
      fill: 2,
    });
  });
});
