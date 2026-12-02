import { describe, expect, it } from "vitest";
import { targetRangeWarningsOf } from "./meal-target-range.ts";

// B3-24 6번 (B2-40 경계, design-v3 37.2): 점심·저녁 둘 다인 레시피는 끼니마다 따로 판정한다.
// 점심 620~780 kcal·45~65 g, 저녁 625~755 kcal·48~65 g.

const both = (kcal: number | null, proteinG: number | null) =>
  targetRangeWarningsOf({ meal: "lunch_dinner", kcal, proteinG });

describe("B3-24 6번: 둘 다인 레시피의 목표 범위 경고는 끼니마다", () => {
  it("칼로리 760·단백질 50: 점심은 경고 없음, 저녁만 칼로리 높음", () => {
    expect(both(760, 50)).toEqual([
      { field: "kcal", direction: "high", slot: "dinner", min: 625, max: 755 },
    ]);
  });

  it.each([
    // 칼로리, 점심 경고, 저녁 경고 (단백질은 두 끼 모두 안인 50)
    [780, null, "high"],
    [781, "high", "high"],
    [755, null, null],
    [756, null, "high"],
  ] as const)(
    "칼로리 %i: 점심 %s, 저녁 %s (B2-40 2번 경계와 같다)",
    (kcal, lunch, dinner) => {
      const warnings = both(kcal, 50);
      expect(warnings.find((w) => w.slot === "lunch")?.direction ?? null).toBe(
        lunch,
      );
      expect(warnings.find((w) => w.slot === "dinner")?.direction ?? null).toBe(
        dinner,
      );
      expect(warnings.every((w) => w.field === "kcal")).toBe(true);
      // 끼니 하나인 레시피와 같은 결과다
      expect(
        targetRangeWarningsOf({ meal: "lunch", kcal, proteinG: 50 }).map(
          (w) => w.direction,
        ),
      ).toEqual(lunch === null ? [] : [lunch]);
      expect(
        targetRangeWarningsOf({ meal: "dinner", kcal, proteinG: 50 }).map(
          (w) => w.direction,
        ),
      ).toEqual(dinner === null ? [] : [dinner]);
    },
  );

  it.each([
    // 단백질, 점심 경고, 저녁 경고 (칼로리는 두 끼 모두 안인 700)
    [44, "low", "low"],
    [45, null, "low"],
    [48, null, null],
    [47, null, "low"],
  ] as const)("단백질 %i: 점심 %s, 저녁 %s", (proteinG, lunch, dinner) => {
    const warnings = both(700, proteinG);
    expect(warnings.find((w) => w.slot === "lunch")?.direction ?? null).toBe(
      lunch,
    );
    expect(warnings.find((w) => w.slot === "dinner")?.direction ?? null).toBe(
      dinner,
    );
    expect(warnings.every((w) => w.field === "proteinG")).toBe(true);
  });

  it("두 끼 모두 벗어나면 칼로리 점심·저녁, 단백질 점심·저녁 순서다", () => {
    expect(
      both(790, 40).map((w) => `${w.field}/${w.slot}/${w.direction}`),
    ).toEqual([
      "kcal/lunch/high",
      "kcal/dinner/high",
      "proteinG/lunch/low",
      "proteinG/dinner/low",
    ]);
  });

  it("값이 없으면 그 항목은 판정하지 않는다", () => {
    expect(both(null, null)).toEqual([]);
  });
});
