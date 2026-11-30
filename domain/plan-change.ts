/**
 * 식단을 바꾸는 쓰기 함수(data/week-plan.ts, data/meal-change.ts)의 결과 타입.
 * 거절은 예외가 아니라 값으로 오고, 사유는 문구가 아니라 코드다 (docs/archive/api.md 6장).
 * 화면은 코드로 docs/design.md 2.6의 문구를 고른다. 표에 없는 코드는 "지금은 할 수 없는 동작입니다"로 보인다.
 */
import type { DayVerdict } from "./day-verdict.ts";
import type { GenerateRefusal } from "./generate-week-plan.ts";
import type { MealRecipeView, SnackChangeView } from "./week-plan-view.ts";

/**
 * 식단 쓰기가 거절되는 사유.
 * - invalid_input: 날짜나 끼니, 레시피 id의 모양이 틀렸다. 화면이 보낸 값이면 나오지 않는다.
 * - past_week: 과거 주는 보기 전용이다 (N1).
 * - confirmed_week: 확정한 주는 새로 짤 수 없다 (Q6).
 * - no_plan: 그 주에 저장된 식단이 없다.
 * - cheat_cell: 치팅 칸은 바꿀 수 없다.
 * - not_recipe_cell: 교체하려는 칸이 외식·스킵 칸이다. 해제한 뒤에 교체한다.
 * - not_a_candidate: 고른 레시피가 지금 식단에서는 교체 후보가 아니다.
 * - not_marked_out: 해제하려는 칸이 외식·스킵 칸이 아니다.
 * - no_recipe_fits: 해제해도 넣을 수 있는 레시피(규칙 2·3)가 없다 (Q8).
 */
export const PLAN_CHANGE_REFUSALS = [
  "invalid_input",
  "past_week",
  "confirmed_week",
  "no_plan",
  "cheat_cell",
  "not_recipe_cell",
  "not_a_candidate",
  "not_marked_out",
  "no_recipe_fits",
] as const;
export type PlanChangeRefusal = (typeof PLAN_CHANGE_REFUSALS)[number];

type Refused<Reason extends string> = { ok: false; reason: Reason };

/** 새로 짜기. */
export type RegenerateWeekPlanResult =
  /** missedDayCount: 기준을 맞추지 못한 날의 수 (docs/design.md 2.6의 알림). */
  | { ok: true; missedDayCount: number }
  | Refused<"invalid_input" | "past_week" | "confirmed_week" | GenerateRefusal>;

/** 확정. */
export type ConfirmWeekPlanResult =
  | { ok: true }
  | Refused<"invalid_input" | "past_week" | "no_plan">;

/** 끼니 교체. */
export type SaveMealSwapResult =
  /** snackChange: 간식이 함께 바뀌었으면 무엇에서 무엇으로 바뀌었는지, 아니면 null (R7). */
  | { ok: true; snackChange: SnackChangeView | null }
  | Refused<
      | "invalid_input"
      | "past_week"
      | "no_plan"
      | "cheat_cell"
      | "not_recipe_cell"
      | "not_a_candidate"
    >;

/** 외식·스킵 표시. */
export type SaveMealOutResult =
  | { ok: true }
  | Refused<"invalid_input" | "past_week" | "no_plan" | "cheat_cell">;

/** 외식·스킵 해제. */
export type ReleaseMealOutResult =
  | {
      ok: true;
      /** 자동으로 들어간 레시피. */
      recipe: MealRecipeView;
      /** 간식이 함께 바뀌었으면 무엇에서 무엇으로 바뀌었는지, 아니면 null. */
      snackChange: SnackChangeView | null;
      /** 넣은 뒤 그 날의 합계와 판정. 완료 알림의 문구를 고르는 데 쓴다 (docs/design.md 2.6). */
      verdict: DayVerdict;
    }
  | Refused<
      | "invalid_input"
      | "past_week"
      | "no_plan"
      | "cheat_cell"
      | "not_marked_out"
      | "no_recipe_fits"
    >;
