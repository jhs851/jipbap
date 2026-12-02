/**
 * 식단 화면의 저장 API (docs/api-v2.md 4.2 새로 짜기, 4.3 확정, 4.4 교체, 4.5·4.6 외식·스킵, 4.7 평가).
 * 거절 사유 목록은 API 문서의 목록 그대로다. 목록 밖의 사유와 500·네트워크 실패는 예상 못 한 오류다 (2.2).
 */

import type { PlaceLeftoverResult } from "../../../domain/leftover.ts";
import type {
  ClearMealRatingResult,
  MealRating,
  SaveMealRatingResult,
} from "../../../domain/meal-rating.ts";
import type {
  ConfirmWeekPlanResult,
  RegenerateWeekPlanResult,
  ReleaseMealOutResult,
  SaveMealOutResult,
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

const MARK_OUT_REASONS = [
  "invalid_input",
  "past_week",
  "no_plan",
  "cheat_cell",
] as const satisfies readonly Refusal<SaveMealOutResult>["reason"][];

const RELEASE_OUT_REASONS = [
  "invalid_input",
  "past_week",
  "no_plan",
  "cheat_cell",
  "not_marked_out",
  "no_recipe_fits",
] as const satisfies readonly Refusal<ReleaseMealOutResult>["reason"][];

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

export type MarkOutOutcome = ApiResult<
  Success<SaveMealOutResult>,
  Refusal<SaveMealOutResult>
>;
export type ReleaseOutOutcome = ApiResult<
  Success<ReleaseMealOutResult>,
  Refusal<ReleaseMealOutResult>
>;

/** 외식·스킵 표시 (4.5) */
export function markMealOut(
  date: string,
  slot: Slot,
  kind: "eat_out" | "skip",
): Promise<MarkOutOutcome> {
  return requestApi(`/api/meals/${date}/${slot}/out`, {
    method: "PUT",
    body: { kind },
    rejectionReasons: MARK_OUT_REASONS,
  });
}

/** 외식·스킵 해제: 규칙을 지키는 메뉴가 자동으로 들어간다 (4.6) */
export function releaseMealOut(
  date: string,
  slot: Slot,
): Promise<ReleaseOutOutcome> {
  return requestApi(`/api/meals/${date}/${slot}/out`, {
    method: "DELETE",
    rejectionReasons: RELEASE_OUT_REASONS,
  });
}

/** 평가 저장·지우기의 거절 사유 (4.7). 두 동작이 같은 목록이다 */
const RATING_REASONS = [
  "invalid_input",
  "past_week",
  "future_meal",
  "snack_not_rated",
  "no_plan",
  "cheat_cell",
  "not_recipe_cell",
] as const satisfies readonly Refusal<SaveMealRatingResult>["reason"][];

export type SaveRatingOutcome = ApiResult<
  Success<SaveMealRatingResult>,
  Refusal<SaveMealRatingResult>
>;
export type ClearRatingOutcome = ApiResult<
  Success<ClearMealRatingResult>,
  Refusal<ClearMealRatingResult>
>;

/** 먹은 뒤 평가 저장. 다시 부르면 바뀐다 (4.7) */
export function saveMealRating(
  date: string,
  slot: Slot,
  rating: MealRating,
): Promise<SaveRatingOutcome> {
  return requestApi(`/api/meals/${date}/${slot}/rating`, {
    method: "PUT",
    body: { rating },
    rejectionReasons: RATING_REASONS,
  });
}

/** 먹은 뒤 평가 지우기 (4.7) */
export function clearMealRating(
  date: string,
  slot: Slot,
): Promise<ClearRatingOutcome> {
  return requestApi(`/api/meals/${date}/${slot}/rating`, {
    method: "DELETE",
    rejectionReasons: RATING_REASONS,
  });
}

/** 남은 끼니 넣기·옮기기의 거절 사유 (api-v3 7.2) */
const PLACE_LEFTOVER_REASONS = [
  "invalid_input",
  "past_week",
  "no_plan",
  "not_two_meal",
  "not_after_first_meal",
  "not_lunch_dinner",
  "not_recipe_cell",
  "other_week",
] as const satisfies readonly Refusal<PlaceLeftoverResult>["reason"][];

export type PlaceLeftoverOutcome = ApiResult<
  Success<PlaceLeftoverResult>,
  Refusal<PlaceLeftoverResult>
>;

/** 남은 끼니 넣기·옮기기 (api-v3 7.2). 주소의 칸은 처음 끼니 칸이다 */
export function placeLeftover(
  first: { date: string; slot: Slot },
  target: { date: string; slot: Slot },
): Promise<PlaceLeftoverOutcome> {
  return requestApi(`/api/meals/${first.date}/${first.slot}/leftover`, {
    method: "PUT",
    body: { targetDate: target.date, targetSlot: target.slot },
    rejectionReasons: PLACE_LEFTOVER_REASONS,
  });
}
