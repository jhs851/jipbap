/**
 * 식단 화면의 저장 API (docs/api-v2.md 4.2 새로 짜기, 4.3 확정, 4.4 교체).
 * 거절 사유 목록은 API 문서의 목록 그대로다. 목록 밖의 사유와 500·네트워크 실패는 예상 못 한 오류다 (2.2).
 */
import type {
  ConfirmWeekPlanResult,
  RegenerateWeekPlanResult,
  SaveMealSwapResult,
} from "../../../domain/plan-change.ts";
import type { Slot } from "../../../domain/recipe.ts";
import { type ApiResult, requestApi } from "../api/request-api";

type Success<T> = Extract<T, { ok: true }>;
type Refusal<T> = Extract<T, { ok: false }>;

const REGENERATE_REASONS = [
  "invalid_input",
  "past_week",
  "confirmed_week",
  "lunch_recipes_too_few",
  "dinner_recipes_too_few",
  "not_enough_recipes",
] as const satisfies readonly Refusal<RegenerateWeekPlanResult>["reason"][];

const CONFIRM_REASONS = [
  "invalid_input",
  "past_week",
  "no_plan",
] as const satisfies readonly Refusal<ConfirmWeekPlanResult>["reason"][];

const SWAP_REASONS = [
  "invalid_input",
  "past_week",
  "no_plan",
  "cheat_cell",
  "not_recipe_cell",
  "not_a_candidate",
] as const satisfies readonly Refusal<SaveMealSwapResult>["reason"][];

export type RegenerateOutcome = ApiResult<
  Success<RegenerateWeekPlanResult>,
  Refusal<RegenerateWeekPlanResult>
>;
export type ConfirmOutcome = ApiResult<
  Success<ConfirmWeekPlanResult>,
  Refusal<ConfirmWeekPlanResult>
>;
export type SwapOutcome = ApiResult<
  Success<SaveMealSwapResult>,
  Refusal<SaveMealSwapResult>
>;

export function regenerateWeekPlan(
  weekStart: string,
): Promise<RegenerateOutcome> {
  return requestApi(`/api/weeks/${weekStart}/plan/regenerate`, {
    method: "POST",
    rejectionReasons: REGENERATE_REASONS,
  });
}

export function confirmWeekPlan(weekStart: string): Promise<ConfirmOutcome> {
  return requestApi(`/api/weeks/${weekStart}/plan/confirm`, {
    method: "POST",
    rejectionReasons: CONFIRM_REASONS,
  });
}

export function saveMealSwap(
  date: string,
  slot: Slot,
  recipeId: number,
): Promise<SwapOutcome> {
  return requestApi(`/api/meals/${date}/${slot}/recipe`, {
    method: "PUT",
    body: { recipeId },
    rejectionReasons: SWAP_REASONS,
  });
}
