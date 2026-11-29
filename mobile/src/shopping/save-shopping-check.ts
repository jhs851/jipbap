import type { SaveShoppingCheckResult } from "../../../domain/shopping-check.ts";
import { type ApiResult, requestApi } from "../api/request-api";

type Refusal = Extract<SaveShoppingCheckResult, { ok: false }>;

const CHECK_REASONS = [
  "invalid_input",
  "past_week",
  "no_confirmed_plan",
  "unknown_ingredient",
] as const satisfies readonly Refusal["reason"][];

export type CheckOutcome = ApiResult<
  Extract<SaveShoppingCheckResult, { ok: true }>,
  Refusal
>;

/** "집에 있음" 체크 저장 (`PUT /api/weeks/{weekStart}/shopping-checks/{ingredientId}`, docs/api-v2.md 5.2). 바뀐 뒤의 값을 보낸다. */
export function saveShoppingCheck(
  weekStart: string,
  ingredientId: number,
  haveAtHome: boolean,
): Promise<CheckOutcome> {
  return requestApi(`/api/weeks/${weekStart}/shopping-checks/${ingredientId}`, {
    method: "PUT",
    body: { haveAtHome },
    rejectionReasons: CHECK_REASONS,
  });
}
