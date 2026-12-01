/**
 * `GET /api/weeks/{weekStart}/remembered-meals`: 그 주의 기억해 둔 일정 (B2-31, docs/api-v2.md 4.8, v2 Q30 B).
 *
 * 다음 주 식단이 없을 때 대화로 말한 외식·스킵 목록이다. 식단이 없는 주의 "식단 없음" 화면이 함께 보여 준다 (F2-37).
 * 식단을 만들 때 반영한 일정은 사라지고, 치팅 칸이 돼 반영하지 못한 일정만 unappliedReason과 함께 남는다 (B2-32 3번).
 * 식단 읽기(4.1)와 따로 둔다 (B2-31 6번, be 판단: 식단 view의 모양을 바꾸지 않기 위해).
 */

import { getRememberedMeals } from "../../../../../data/remembered-meals.ts";
import type { RememberedMealsSuccess } from "../../../../../domain/api-responses.ts";
import { isWeekStart } from "../../../../../domain/date.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { runApi } from "../../../_shared/run-api.ts";

export function GET(
  request: Request,
  ctx: RouteContext<"/api/weeks/[weekStart]/remembered-meals">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const { weekStart } = await ctx.params;
    if (!isWeekStart(weekStart)) return rejectAtApiLayer("invalid_input");
    const body: RememberedMealsSuccess = {
      ok: true,
      view: await getRememberedMeals(userId, weekStart),
    };
    return apiJson(body);
  });
}
