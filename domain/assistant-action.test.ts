import { describe, expect, it } from "vitest";
import {
  type AssistantAction,
  diffWeekSnapshots,
  type WeekSnapshot,
  weekStartOfAction,
} from "./assistant-action.ts";

// B2-18 3번: 할 일 줄의 "적용하면 바뀌는 것"을 앞뒤 상태의 차이로 낸다. DB 없이 순수 함수만 본다.

const WEEK = "2026-11-30";

const empty: WeekSnapshot = {
  weekStart: WEEK,
  status: null,
  cells: [],
  days: [],
  needs: [],
  checked: [],
  ratings: [],
  remembered: [],
};

const salmon = { id: 9, name: "연어 구이 + 밥", kcal: 610, proteinG: 48 };
const verdict = (kcal: number) => ({
  kcal,
  proteinG: 150,
  status: "missed" as const,
  reasons: ["protein_low" as const],
});

const draft: WeekSnapshot = {
  ...empty,
  status: "draft",
  cells: [
    { date: "2026-12-02", slot: "lunch", kind: "cheat", recipe: null },
    { date: "2026-12-02", slot: "dinner", kind: "recipe", recipe: salmon },
  ],
  days: [{ date: "2026-12-02", verdict: verdict(1700) }],
  needs: [
    { ingredientId: 1, name: "연어", unit: "g", amount: 360 },
    { ingredientId: 2, name: "현미밥", unit: "개", amount: 12 },
  ],
};

describe("B2-18 diffWeekSnapshots", () => {
  it("같은 상태면 null이다", () => {
    expect(diffWeekSnapshots(draft, draft)).toBeNull();
    expect(diffWeekSnapshots(empty, empty)).toBeNull();
  });

  it("다른 주끼리는 비교하지 않는다 (넘긴 쪽의 실수)", () => {
    expect(() =>
      diffWeekSnapshots(draft, { ...draft, weekStart: "2026-12-07" }),
    ).toThrow();
  });

  it("칸이 바뀐 날의 판정, 줄어든·빠진 필요량이 온다. 바뀌지 않은 칸과 필요량은 없다", () => {
    const after: WeekSnapshot = {
      ...draft,
      cells: [
        draft.cells[0] as WeekSnapshot["cells"][number],
        { date: "2026-12-02", slot: "dinner", kind: "eat_out", recipe: null },
      ],
      days: [{ date: "2026-12-02", verdict: verdict(1090) }],
      needs: [{ ingredientId: 2, name: "현미밥", unit: "개", amount: 11 }],
    };
    expect(diffWeekSnapshots(draft, after)).toEqual({
      weekStart: WEEK,
      status: null,
      cells: [
        {
          date: "2026-12-02",
          slot: "dinner",
          before: draft.cells[1],
          after: after.cells[1],
        },
      ],
      days: [
        { date: "2026-12-02", before: verdict(1700), after: verdict(1090) },
      ],
      // 지금 목록의 순서가 먼저, 빠진 품목은 그 뒤
      shopping: [
        { ingredientId: 2, name: "현미밥", unit: "개", before: 12, after: 11 },
        { ingredientId: 1, name: "연어", unit: "g", before: 360, after: null },
      ],
      checks: [],
      ratings: [],
      remembered: [],
    });
  });

  it("식단이 없던 주가 생기면 상태 없음 → 초안이고 칸의 before는 null이다", () => {
    const change = diffWeekSnapshots(empty, draft);
    expect(change?.status).toEqual({ before: null, after: "draft" });
    expect(change?.cells.map((cell) => cell.before)).toEqual([null, null]);
    expect(change?.days).toEqual([
      { date: "2026-12-02", before: null, after: verdict(1700) },
    ]);
    expect(change?.shopping.every((item) => item.before === null)).toBe(true);
  });

  it("체크와 평가의 변화만 있어도 변화다", () => {
    const checked = diffWeekSnapshots(draft, {
      ...draft,
      checked: [{ ingredientId: 2, name: "현미밥" }],
    });
    expect(checked?.checks).toEqual([
      { ingredientId: 2, name: "현미밥", before: false, after: true },
    ]);
    const rated = diffWeekSnapshots(
      {
        ...draft,
        ratings: [{ date: "2026-12-02", slot: "dinner", rating: "meh" }],
      },
      draft,
    );
    expect(rated?.ratings).toEqual([
      { date: "2026-12-02", slot: "dinner", before: "meh", after: null },
    ]);
  });
});

describe("B2-18 weekStartOfAction", () => {
  it("칸 동작은 그 날짜의 주, 주 동작은 그 주", () => {
    const cases: [AssistantAction, string][] = [
      [
        {
          type: "mark_meal_out",
          date: "2026-12-06",
          slot: "lunch",
          kind: null,
        },
        WEEK,
      ],
      [
        {
          type: "rate_meal",
          date: "2026-11-30",
          slot: "dinner",
          rating: "meh",
        },
        WEEK,
      ],
      [
        {
          type: "regenerate_week",
          weekStart: "2026-12-07",
          seed: 1,
          keepPastDays: false,
        },
        "2026-12-07",
      ],
      [
        {
          type: "set_shopping_check",
          weekStart: WEEK,
          ingredientId: 1,
          haveAtHome: true,
        },
        WEEK,
      ],
    ];
    for (const [action, expected] of cases) {
      expect(weekStartOfAction(action)).toBe(expected);
    }
  });
});
