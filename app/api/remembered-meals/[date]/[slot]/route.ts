/**
 * `DELETE /api/remembered-meals/{date}/{slot}`: 기억해 둔 일정 하나 지우기 (B2-31 3번, docs/api-v2.md 4.8).
 *
 * 앱은 기억해 둔 일정을 보고 지우기만 한다 (po 판단). 반영하지 못한 일정(unappliedReason)도 이것으로 지운다.
 * 기억이 없던 끼니를 지워도 ok다. 칸 모양이 틀리면 400 invalid_input (4.4와 같은 readMealPath).
 */

import { forgetRememberedMeal } from "../../../../../data/remembered-meals.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { runApi } from "../../../_shared/run-api.ts";
import { readMealPath } from "../../../meals/[date]/[slot]/meal-path.ts";

export function DELETE(
  request: Request,
  ctx: RouteContext<"/api/remembered-meals/[date]/[slot]">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const meal = readMealPath(await ctx.params);
    if (meal === null) return rejectAtApiLayer("invalid_input");
    return apiJson(await forgetRememberedMeal(userId, meal));
  });
}
