import type {
  ApplyLine,
  AssistantAction,
  AssistantProposalLine,
} from "../../../domain/assistant-action.ts";
import { line } from "../assistant/testing/proposal-fixtures";
import { appliedMarks } from "./applied-lines";

function applied(
  source: AssistantProposalLine,
  action: AssistantAction = source.preview.action as AssistantAction,
): ApplyLine {
  return {
    action,
    basis: source.preview.basis ?? { before: "", after: "" },
  };
}

const ACTIONS: AssistantAction[] = [
  { type: "mark_meal_out", date: "2026-12-10", slot: "dinner", kind: null },
  { type: "swap_meal", date: "2026-12-11", slot: "lunch", recipeId: 3 },
  { type: "release_meal_out", date: "2026-12-09", slot: "dinner" },
  {
    type: "regenerate_week",
    weekStart: "2026-12-07",
    seed: 42,
    keepPastDays: true,
  },
  { type: "confirm_week", weekStart: "2026-12-07" },
  {
    type: "set_shopping_check",
    weekStart: "2026-12-07",
    ingredientId: 5,
    haveAtHome: true,
  },
  { type: "rate_meal", date: "2026-12-07", slot: "lunch", rating: "again" },
  { type: "remember_meal_out", date: "2026-12-16", slot: "lunch", kind: null },
  {
    type: "place_leftover",
    date: "2026-12-07",
    slot: "dinner",
    targetDate: "2026-12-08",
    targetSlot: "lunch",
  },
  { type: "set_recipe_hidden", recipeId: 7, hidden: true },
];

describe("appliedMarks (design-v3 46.3 적용한 줄 맞추기)", () => {
  it("적용하지 않은 턴은 null", () => {
    expect(appliedMarks([], null)).toBeNull();
  });

  it("줄 종류마다: 적용한 줄은 applied, 뺀 줄은 applied false", () => {
    const lines = ACTIONS.map((action, index) =>
      line(`line-${index + 1}`, action, []),
    );
    // 홀수 번째만 적용
    const sent = lines
      .filter((_, index) => index % 2 === 0)
      .map((source) => applied(source));
    const marks = appliedMarks(lines, sent);
    lines.forEach((source, index) => {
      expect(marks?.[source.id]?.applied).toBe(index % 2 === 0);
    });
  });

  it("외식·스킵 줄은 고른 값이 달라도 맞고, 고른 값을 돌려준다", () => {
    const lines = [line("line-1", ACTIONS[0] as AssistantAction, [])];
    const marks = appliedMarks(lines, [
      applied(lines[0] as AssistantProposalLine, {
        type: "mark_meal_out",
        date: "2026-12-10",
        slot: "dinner",
        kind: "skip",
      }),
    ]);
    expect(marks).toEqual({ "line-1": { applied: true, kind: "skip" } });
  });

  it("같은 할 일 줄이 둘이면 앞에서부터 하나씩 짝짓는다", () => {
    const action = ACTIONS[5] as AssistantAction;
    const lines = [line("line-1", action, []), line("line-2", action, [])];
    const marks = appliedMarks(lines, [
      applied(lines[0] as AssistantProposalLine),
    ]);
    expect(marks?.["line-1"]?.applied).toBe(true);
    expect(marks?.["line-2"]?.applied).toBe(false);
  });

  it("키 순서가 달라도 같은 줄이다 (서버가 저장한 JSON)", () => {
    const lines = [line("line-1", ACTIONS[1] as AssistantAction, [])];
    const reordered = JSON.parse(
      '{"recipeId":3,"slot":"lunch","date":"2026-12-11","type":"swap_meal"}',
    ) as AssistantAction;
    expect(
      appliedMarks(lines, [
        applied(lines[0] as AssistantProposalLine, reordered),
      ])?.["line-1"]?.applied,
    ).toBe(true);
  });
});
