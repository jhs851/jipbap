/**
 * `POST /api/weeks/{weekStart}/plan/confirm`: 확정 (B2-03, docs/api-v2.md 4.3).
 *
 * 웹 식단 화면의 확정과 같은 data/ 함수(confirmWeekPlan)를 부르고 결과를 그대로 200으로 돌려준다.
 * 두 번 불러도 ok다. 식단이 없으면 no_plan, 과거 주는 past_week다.
 *
 * - 본문은 `{}`다 (2.4).
 * - 오늘은 getTodayForApi로 구해 넘긴다 (7.2).
 */

import { getTodayForApi } from "../../../../../../data/today.ts";
import { confirmWeekPlan } from "../../../../../../data/week-plan.ts";
import { isWeekStart } from "../../../../../../domain/date.ts";
import { apiJson, rejectAtApiLayer } from "../../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../../_shared/json-body.ts";
import { runApi } from "../../../../_shared/run-api.ts";

export function POST(
  request: Request,
  ctx: RouteContext<"/api/weeks/[weekStart]/plan/confirm">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const { weekStart } = await ctx.params;
    if (!isWeekStart(weekStart)) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const today = await getTodayForApi(request);
    return apiJson(
      await confirmWeekPlan(userId, weekStart, undefined, { today }),
    );
  });
}
