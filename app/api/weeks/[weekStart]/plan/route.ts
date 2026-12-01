/**
 * `GET /api/weeks/{weekStart}/plan`: 한 주 식단을 화면용으로 읽는다 (B2-02, docs/api-v2.md 4.1).
 *
 * 웹 식단 화면과 같은 data/ 함수(getWeekPlanView)를 부르고 결과를 `view`에 그대로 싣는다.
 * 하루 합계·판정·사유, 21칸의 kind, 레시피 칸의 이름·칼로리·단백질·교체 후보, 주 상태, 과거 주 여부가 모두 들어 있다.
 * 식단이 없는 주는 오류가 아니라 view.plan이 null이다.
 *
 * - getWeekPlanView는 월요일이 아니면 예외를 던지므로 먼저 isWeekStart로 거른다 ("abc"가 500이 되지 않게, B2-01 3번).
 * - 오늘은 getTodayForApi로 구해 넘긴다. 넘기지 않으면 getWeekPlanView가 웹용 getToday(쿠키)를 읽어
 *   앱 테스트의 X-E2E-Today가 걸리지 않는다 (docs/api-v2.md 7.2).
 * - 캐시: 주소 값과 getTodayForApi(`await io()`)와 DB를 읽어 요청마다 돈다 (6장).
 */

import { getTodayForApi } from "../../../../../data/today.ts";
import { getWeekPlanView } from "../../../../../data/week-plan.ts";
import type { WeekPlanSuccess } from "../../../../../domain/api-responses.ts";
import { isWeekStart } from "../../../../../domain/date.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { runApi } from "../../../_shared/run-api.ts";

export function GET(
  request: Request,
  ctx: RouteContext<"/api/weeks/[weekStart]/plan">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const { weekStart } = await ctx.params;
    if (!isWeekStart(weekStart)) return rejectAtApiLayer("invalid_input");
    const today = await getTodayForApi(request);
    // db는 기본값(앱의 DB)을 쓴다.
    const view = await getWeekPlanView(userId, weekStart, undefined, { today });
    const body: WeekPlanSuccess = { ok: true, view };
    return apiJson(body);
  });
}
