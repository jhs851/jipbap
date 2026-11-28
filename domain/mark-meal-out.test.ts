import { describe, expect, it } from "vitest";
import { generateWeekPlan } from "./generate-week-plan.ts";
import { markMealOut } from "./mark-meal-out.ts";
import {
  DEFAULT_INPUT,
  expectGenerated,
} from "./testing/generation-fixtures.ts";

// B-11 5번: 외식/스킵으로 표시해도 다른 칸은 다시 짜지지 않는다 (나머지 재조정은 SPEC v2 범위).

const { plan } = expectGenerated(
  generateWeekPlan({ ...DEFAULT_INPUT, seed: 7 }),
);
const WEDNESDAY_DINNER = { date: "2026-12-02", slot: "dinner" } as const;

describe("B-11 5번 [규칙 7]: 표시한 칸만 바뀐다", () => {
  it("수요일 저녁을 외식으로 표시하면 그 칸은 eat_out, 레시피 없음이 되고 다른 20칸은 그대로다", () => {
    const result = markMealOut(plan, WEDNESDAY_DINNER, "eat_out");
    if (!result.ok) throw new Error(result.reason);

    const changed = result.plan.items.filter(
      (item, index) =>
        JSON.stringify(item) !== JSON.stringify(plan.items[index]),
    );
    expect(result.plan.items).toHaveLength(21);
    expect(changed).toEqual([
      { ...WEDNESDAY_DINNER, kind: "eat_out", recipeId: null },
    ]);
    expect(result.plan.weekStart).toBe(plan.weekStart);
  });

  it("스킵으로 표시해도 같다", () => {
    const result = markMealOut(
      plan,
      { date: "2026-12-04", slot: "lunch" },
      "skip",
    );
    if (!result.ok) throw new Error(result.reason);

    const changed = result.plan.items.filter(
      (item, index) =>
        JSON.stringify(item) !== JSON.stringify(plan.items[index]),
    );
    expect(changed).toEqual([
      { date: "2026-12-04", slot: "lunch", kind: "skip", recipeId: null },
    ]);
  });

  it("간식 칸도 표시할 수 있다", () => {
    const result = markMealOut(
      plan,
      { date: "2026-12-01", slot: "snack" },
      "skip",
    );
    if (!result.ok) throw new Error(result.reason);

    expect(result.plan.items).toContainEqual({
      date: "2026-12-01",
      slot: "snack",
      kind: "skip",
      recipeId: null,
    });
  });

  it("받은 식단은 바꾸지 않는다", () => {
    const before = JSON.stringify(plan);
    markMealOut(plan, WEDNESDAY_DINNER, "eat_out");
    expect(JSON.stringify(plan)).toBe(before);
  });

  it("치팅 칸은 표시할 수 없다", () => {
    expect(
      markMealOut(plan, { date: "2026-12-06", slot: "lunch" }, "eat_out"),
    ).toEqual({ ok: false, reason: "cheat_cell" });
  });

  it("식단에 없는 칸을 가리키면 오류를 던진다 (넘긴 쪽의 실수)", () => {
    expect(() =>
      markMealOut(plan, { date: "2026-12-07", slot: "lunch" }, "eat_out"),
    ).toThrow();
  });
});
