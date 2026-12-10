import { describe, expect, it } from "vitest";
import type { BundleOption } from "../content/bundle-option.ts";
import { planBundleMix } from "./bundle-mix.ts";

/** 묶음 옵션 대역 (요소는 쓰지 않는다) */
function options(
  sizes: number[],
  unit: BundleOption["unit"] = "개",
): BundleOption[] {
  return sizes.map((size) => ({
    size,
    unit,
    element: {} as HTMLElement,
    selected: false,
    prefix: null,
  }));
}

describe("묶음 섞어 담기 (심바 2026-12-11, 372행과 같은 셈)", () => {
  it("1·4개, 5 → 4개 × 1 + 1개 × 1 (15/15 두부)", () => {
    expect(planBundleMix(options([1, 4]), 5)).toEqual([
      { bundle: { size: 4, unit: "개" }, fill: 1 },
      { bundle: { size: 1, unit: "개" }, fill: 1 },
    ]);
  });

  it("1·2·4개, 7 → 4 + 2 + 1 (큰 묶음부터)", () => {
    expect(planBundleMix(options([4, 1, 2]), 7)).toEqual([
      { bundle: { size: 4, unit: "개" }, fill: 1 },
      { bundle: { size: 2, unit: "개" }, fill: 1 },
      { bundle: { size: 1, unit: "개" }, fill: 1 },
    ]);
  });

  it("1·4개, 9 → 4개 × 2 + 1개 × 1", () => {
    expect(planBundleMix(options([1, 4]), 9)).toEqual([
      { bundle: { size: 4, unit: "개" }, fill: 2 },
      { bundle: { size: 1, unit: "개" }, fill: 1 },
    ]);
  });

  it.each([
    ["한 묶음으로 끝남 (1·4개, 8 → planBundle이 4개 × 2)", [1, 4], 8],
    ["1개만 (1개, 5)", [1], 5],
    [
      "1단위 묶음 없음 (2·4개, 6) — 나머지를 채울 수 없을 수 있어 섞지 않음",
      [2, 4],
      6,
    ],
    ["1단위 묶음 없음 (2·4개, 5)", [2, 4], 5],
    [
      "담을 개수보다 작은 묶음이 1뿐 (1·4개, 3 → planBundle이 1개 × 3)",
      [1, 4],
      3,
    ],
    ["같은 크기 1개 묶음이 둘 (★4)", [1, 1, 4], 5],
    ["담을 개수 0", [1, 4], 0],
  ])("%s → null (지금처럼 planBundle)", (_name, sizes, quantity) => {
    expect(planBundleMix(options(sizes), quantity)).toBeNull();
  });

  it("같은 크기 4개 묶음이 둘이면 4는 쓰지 않고 1·2로 (★4)", () => {
    expect(planBundleMix(options([1, 2, 4, 4]), 5)).toEqual([
      { bundle: { size: 2, unit: "개" }, fill: 2 },
      { bundle: { size: 1, unit: "개" }, fill: 1 },
    ]);
  });

  it("묶음의 단위를 그대로 쓴다 (모)", () => {
    expect(planBundleMix(options([1, 3], "모"), 4)).toEqual([
      { bundle: { size: 3, unit: "모" }, fill: 1 },
      { bundle: { size: 1, unit: "모" }, fill: 1 },
    ]);
  });
});
