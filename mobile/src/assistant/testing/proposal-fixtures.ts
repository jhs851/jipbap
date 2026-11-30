/**
 * 대화 결과(할 일 목록)의 손으로 적은 값. 서버(B2-19~B2-21)가 줄 모양 그대로다 (docs/api-v2.md 10.6·10.7).
 * 대표 장면: 오늘 2026-12-06(일), 2026-12-07 주 초안에 "수요일 저녁 회식, 토요일 점심 외식" (F2-24 1번, B2-19 1·2번).
 */
import type {
  AssistantActionPreview,
  AssistantProposal,
  AssistantProposalLine,
  AssistantProposalNote,
  CellState,
  WeekChange,
} from "../../../../domain/assistant-action.ts";
import type { DayVerdict } from "../../../../domain/day-verdict.ts";
import type { Slot } from "../../../../domain/recipe.ts";
import { recipeIdOf } from "../../plan/testing/plan-fixtures";

export function cell(
  date: string,
  slot: Slot,
  kind: CellState["kind"],
  name?: string,
): CellState {
  return {
    date,
    slot,
    kind,
    recipe:
      name === undefined
        ? null
        : { id: recipeIdOf(name), name, kcal: 650, proteinG: 55 },
  };
}

export function verdict(status: DayVerdict["status"]): DayVerdict {
  return {
    kcal: 1800,
    proteinG: 160,
    status,
    reasons: status === "missed" ? ["protein_low"] : [],
  };
}

export function weekChange(
  weekStart: string,
  parts: Partial<Omit<WeekChange, "weekStart">>,
): WeekChange {
  return {
    weekStart,
    status: null,
    cells: [],
    days: [],
    shopping: [],
    checks: [],
    ratings: [],
    remembered: [],
    ...parts,
  };
}

export function line(
  id: string,
  action: AssistantActionPreview["action"],
  change: WeekChange[],
  notices: AssistantProposalLine["notices"] = [],
): AssistantProposalLine {
  return {
    id,
    notices,
    preview: {
      action,
      outcome: { ok: true },
      change,
      basis: { before: `${id}-before`, after: `${id}-after` },
      fields: null,
    } as AssistantActionPreview,
  };
}

export function note(
  reason: AssistantProposalNote["reason"],
  parts: Partial<AssistantProposalNote> = {},
): AssistantProposalNote {
  return {
    reason,
    date: null,
    slot: null,
    weekStart: null,
    ingredientId: null,
    quote: null,
    screen: null,
    candidates: null,
    fieldErrors: null,
    ...parts,
  };
}

export const WEEK = "2026-12-07";

/** 수요일 저녁 → 외식·스킵 고르기 (회식) */
export const WED_DINNER_CHOOSE = line(
  "line-1",
  { type: "mark_meal_out", date: "2026-12-09", slot: "dinner", kind: null },
  [
    weekChange(WEEK, {
      cells: [
        {
          date: "2026-12-09",
          slot: "dinner",
          before: cell("2026-12-09", "dinner", "recipe", "연어 구이 + 밥"),
          after: cell("2026-12-09", "dinner", "eat_out"),
        },
      ],
      days: [
        {
          date: "2026-12-09",
          before: verdict("met"),
          after: verdict("excluded"),
        },
      ],
      shopping: [
        {
          ingredientId: 11,
          name: "연어",
          unit: "g",
          before: 200,
          after: null,
        },
      ],
    }),
  ],
  ["choose_out_kind"],
);

/** 토요일 점심 → 외식 */
export const SAT_LUNCH_OUT = line(
  "line-2",
  { type: "mark_meal_out", date: "2026-12-12", slot: "lunch", kind: "eat_out" },
  [
    weekChange(WEEK, {
      cells: [
        {
          date: "2026-12-12",
          slot: "lunch",
          before: cell("2026-12-12", "lunch", "recipe", "제육볶음 + 밥"),
          after: cell("2026-12-12", "lunch", "eat_out"),
        },
      ],
      days: [
        {
          date: "2026-12-12",
          before: verdict("met"),
          after: verdict("excluded"),
        },
      ],
      shopping: [
        {
          ingredientId: 12,
          name: "앞다리살",
          unit: "g",
          before: 200,
          after: null,
        },
        {
          ingredientId: 13,
          name: "현미밥",
          unit: "개",
          before: 7,
          after: 6,
        },
      ],
    }),
  ],
);

/** 예외 뒤에 붙은 나머지 새로 짜기 (Q9 B) */
export const REGENERATE_REST = line(
  "line-3",
  { type: "regenerate_week", weekStart: WEEK, seed: 1234, keepPastDays: true },
  [
    weekChange(WEEK, {
      cells: [
        {
          date: "2026-12-08",
          slot: "lunch",
          before: cell("2026-12-08", "lunch", "recipe", "제육볶음 + 밥"),
          after: cell("2026-12-08", "lunch", "recipe", "소고기 안심 + 밥"),
        },
        {
          date: "2026-12-10",
          slot: "dinner",
          before: cell("2026-12-10", "dinner", "recipe", "돼지 목살 구이 + 밥"),
          after: cell("2026-12-10", "dinner", "recipe", "대구 구이 + 밥"),
        },
      ],
    }),
  ],
  ["swapped_meals_may_change", "keeps_out_meals"],
);

export function proposalOf(
  lines: AssistantProposalLine[],
  notes: AssistantProposalNote[] = [],
  answer: string | null = null,
): { ok: true; proposal: AssistantProposal } {
  return { ok: true, proposal: { lines, notes, answer } };
}

/** F2-24 1번의 세 줄 */
export const DINNER_PARTY_PROPOSAL = proposalOf([
  WED_DINNER_CHOOSE,
  SAT_LUNCH_OUT,
  REGENERATE_REST,
]);
