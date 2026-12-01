/**
 * `PUT /api/meals/{date}/{slot}/recipe`: 끼니 교체 (B2-04, docs/api-v2.md 4.4).
 *
 * 본문 `{ recipeId }`는 그 칸 view의 swapCandidates[].recipe.id다 (GET /api/weeks/{weekStart}/plan).
 * 웹 식단 화면의 교체와 같은 data/ 함수(saveMealSwap)를 부르고 결과를 그대로 200으로 돌려준다.
 * 간식이 함께 바뀌었으면 결과의 snackChange에 들어 있다 (v1 Q5, R7).
 *
 * - 칸(date, slot)은 주소에서만 가져온다. 본문에 date·slot이 있어도 쓰지 않는다.
 * - recipeId의 모양 검사(정수인지)는 data/가 한다 (200 invalid_input, v1과 같다).
 * - 오늘은 getTodayForApi로 구해 넘긴다 (과거 주 판단, 7.2).
 */

import { saveMealSwap } from "../../../../../../data/meal-change.ts";
import { getTodayForApi } from "../../../../../../data/today.ts";
import { apiJson, rejectAtApiLayer } from "../../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../../_shared/json-body.ts";
import { runApi } from "../../../../_shared/run-api.ts";
import { readMealPath } from "../meal-path.ts";

export function PUT(
  request: Request,
  ctx: RouteContext<"/api/meals/[date]/[slot]/recipe">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const meal = readMealPath(await ctx.params);
    if (meal === null) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const today = await getTodayForApi(request);
    const input = { ...meal, recipeId: body.body.recipeId };
    return apiJson(await saveMealSwap(userId, input, undefined, { today }));
  });
}
