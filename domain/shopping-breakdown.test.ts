import { describe, expect, it } from "vitest";
import type { WeekPlan } from "./plan.ts";
import { shoppingBreakdown } from "./shopping-breakdown.ts";

// design-v3 38.7: 합산 내역 줄에 그 끼니의 레시피가 두 끼 레시피(처음 끼니)인지 붙는다 (twoMeals).

const STEW = 6;
const JEYUK = 3;
const TOFU = 100;
const PORK = 200;

const RECIPES = [
  { id: STEW, name: "두부 김치찌개 + 밥", twoMeals: true },
  { id: JEYUK, name: "제육볶음 + 밥" },
];

const RECIPE_INGREDIENTS = [
  { recipeId: STEW, ingredientId: TOFU, amount: 1 },
  { recipeId: STEW, ingredientId: PORK, amount: 260 },
  { recipeId: JEYUK, ingredientId: PORK, amount: 180 },
];

const PLAN: WeekPlan = {
  weekStart: "2026-11-30",
  items: [
    { date: "2026-11-30", slot: "lunch", kind: "recipe", recipeId: JEYUK },
    // 처음 끼니. 남은 끼니는 화요일 점심
    { date: "2026-12-01", slot: "dinner", kind: "recipe", recipeId: STEW },
    {
      date: "2026-12-02",
      slot: "lunch",
      kind: "recipe",
      recipeId: STEW,
      leftoverOf: { date: "2026-12-01", slot: "dinner" },
    },
    // 남은 끼니를 아직 넣지 않은 처음 끼니
    { date: "2026-12-03", slot: "dinner", kind: "recipe", recipeId: STEW },
  ],
};

describe("합산 내역의 두 끼 표시 (design-v3 38.7)", () => {
  const usages = shoppingBreakdown(PLAN, RECIPES, RECIPE_INGREDIENTS);

  it("두 끼 레시피의 처음 끼니 줄은 twoMeals true이고 분량은 두 끼 몫이다. 남은 끼니 칸은 줄이 없다", () => {
    expect(
      usages
        .get(PORK)
        ?.map((usage) => [
          usage.date,
          usage.slot,
          usage.amount,
          usage.twoMeals,
        ]),
    ).toEqual([
      ["2026-11-30", "lunch", 180, false],
      ["2026-12-01", "dinner", 260, true],
      ["2026-12-03", "dinner", 260, true],
    ]);
  });

  it("레시피 목록에 twoMeals가 없으면 false다 (늘 온다)", () => {
    const pork = usages.get(PORK) ?? [];
    expect(pork[0]).toStrictEqual({
      date: "2026-11-30",
      weekday: "mon",
      slot: "lunch",
      recipeName: "제육볶음 + 밥",
      amount: 180,
      twoMeals: false,
    });
    expect(usages.get(TOFU)?.every((usage) => usage.twoMeals)).toBe(true);
  });
});
