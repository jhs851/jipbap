import { describe, expect, it } from "vitest";
import {
  MEAL_TARGET_RANGES,
  targetRangeWarningsOf,
} from "./meal-target-range.ts";

// B2-40 2번: 점심·간식·저녁의 양 끝은 경고가 없고 바로 바깥은 그 항목의 낮음/높음이다.

describe("끼니별 목표 범위 판정 (B2-40)", () => {
  it("값은 SPEC 2장 표 그대로다", () => {
    expect(MEAL_TARGET_RANGES).toEqual({
      lunch: { kcal: { min: 620, max: 780 }, proteinG: { min: 45, max: 65 } },
      snack: { kcal: { min: 190, max: 340 }, proteinG: { min: 25, max: 50 } },
      dinner: {
        kcal: { min: 625, max: 755 },
        proteinG: { min: 48, max: 65 },
      },
    });
  });

  it.each([
    ["lunch", 620, 780, 45, 65],
    ["snack", 190, 340, 25, 50],
    ["dinner", 625, 755, 48, 65],
  ] as const)(
    "%s: 칼로리 %i·%i, 단백질 %i·%i(양 끝)는 경고 없음, 바로 바깥은 낮음·높음",
    (slot, kcalMin, kcalMax, proteinMin, proteinMax) => {
      for (const kcal of [kcalMin, kcalMax]) {
        for (const proteinG of [proteinMin, proteinMax]) {
          expect(targetRangeWarningsOf({ meal: slot, kcal, proteinG })).toEqual(
            [],
          );
        }
      }
      const inside = { kcal: kcalMin, proteinG: proteinMin };
      const range = (field: "kcal" | "proteinG") => ({
        slot,
        ...MEAL_TARGET_RANGES[slot][field],
      });
      expect(
        targetRangeWarningsOf({ meal: slot, ...inside, kcal: kcalMin - 1 }),
      ).toEqual([{ field: "kcal", direction: "low", ...range("kcal") }]);
      expect(
        targetRangeWarningsOf({ meal: slot, ...inside, kcal: kcalMax + 1 }),
      ).toEqual([{ field: "kcal", direction: "high", ...range("kcal") }]);
      expect(
        targetRangeWarningsOf({
          meal: slot,
          ...inside,
          proteinG: proteinMin - 1,
        }),
      ).toEqual([
        { field: "proteinG", direction: "low", ...range("proteinG") },
      ]);
      expect(
        targetRangeWarningsOf({
          meal: slot,
          ...inside,
          proteinG: proteinMax + 1,
        }),
      ).toEqual([
        { field: "proteinG", direction: "high", ...range("proteinG") },
      ]);
    },
  );

  it("둘 다 벗어나면 칼로리·단백질 순서로 둘, 값이 없으면 그 항목은 판정하지 않는다", () => {
    expect(
      targetRangeWarningsOf({ meal: "lunch", kcal: 900, proteinG: 30 }),
    ).toMatchObject([
      { field: "kcal", direction: "high" },
      { field: "proteinG", direction: "low" },
    ]);
    expect(
      targetRangeWarningsOf({ meal: "lunch", kcal: null, proteinG: null }),
    ).toEqual([]);
  });
});
