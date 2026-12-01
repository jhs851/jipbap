/**
 * `PUT /api/weeks/{weekStart}/shopping-checks/{ingredientId}`: "집에 있음" 체크와 해제 (B2-06, docs/api-v2.md 5.2).
 *
 * 본문 `{ haveAtHome: boolean }`은 바뀐 뒤의 값이다. 웹 장보기 화면과 같은 data/ 함수(saveShoppingCheck)를 부르고
 * 결과를 그대로 200으로 돌려준다. 과거 주는 past_week(L4), 확정된 식단이 없으면 no_confirmed_plan이다.
 *
 * - 주와 재료 id는 주소에서만 가져온다. 모양이 틀리면 400 invalid_input이다 (2.3).
 * - haveAtHome의 모양 검사(참/거짓)는 data/가 한다 (200 invalid_input).
 * - 오늘은 getTodayForApi로 구해 넘긴다 (7.2).
 */

import { saveShoppingCheck } from "../../../../../../data/shopping-list.ts";
import { getTodayForApi } from "../../../../../../data/today.ts";
import { isWeekStart } from "../../../../../../domain/date.ts";
import { apiJson, rejectAtApiLayer } from "../../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../../_shared/json-body.ts";
import { readPathId } from "../../../../_shared/path-id.ts";
import { runApi } from "../../../../_shared/run-api.ts";

export function PUT(
  request: Request,
  ctx: RouteContext<"/api/weeks/[weekStart]/shopping-checks/[ingredientId]">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const params = await ctx.params;
    const ingredientId = readPathId(params.ingredientId);
    if (!isWeekStart(params.weekStart) || ingredientId === null) {
      return rejectAtApiLayer("invalid_input");
    }
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const today = await getTodayForApi(request);
    const input = {
      weekStart: params.weekStart,
      ingredientId,
      haveAtHome: body.body.haveAtHome,
    };
    return apiJson(
      await saveShoppingCheck(userId, input, undefined, { today }),
    );
  });
}
