/**
 * `POST /api/weeks/{weekStart}/plan/regenerate`: 새로 짜기 (B2-03, docs/api-v2.md 4.2).
 *
 * 웹 식단 화면의 새로 짜기와 같은 data/ 함수(regenerateWeekPlan)를 부르고 결과를 그대로 200으로 돌려준다.
 * 초안이 있으면 새 결과로 바꾸고 외식·스킵 칸은 남긴다(Q8). 확정된 주는 confirmed_week, 과거 주는 past_week다.
 *
 * - 본문은 `{}`다 (2.4. 본문 없는 POST는 다른 웹사이트의 폼으로도 보낼 수 있어 막는다).
 * - 오늘은 getTodayForApi로 구해 넘긴다 (과거 주 판단이 앱 테스트의 X-E2E-Today를 따르게, 7.2).
 */

import { getTodayForApi } from "../../../../../../data/today.ts";
import { regenerateWeekPlan } from "../../../../../../data/week-plan.ts";
import { isWeekStart } from "../../../../../../domain/date.ts";
import { apiJson, rejectAtApiLayer } from "../../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../../_shared/json-body.ts";
import { runApi } from "../../../../_shared/run-api.ts";

export function POST(
  request: Request,
  ctx: RouteContext<"/api/weeks/[weekStart]/plan/regenerate">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const { weekStart } = await ctx.params;
    if (!isWeekStart(weekStart)) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const today = await getTodayForApi(request);
    // db는 기본값(앱의 DB), 난수 시드는 매번 새로 뽑는다.
    return apiJson(
      await regenerateWeekPlan(userId, weekStart, undefined, { today }),
    );
  });
}
