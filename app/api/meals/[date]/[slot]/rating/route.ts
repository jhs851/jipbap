/**
 * v2 A3 먹은 뒤 평가 (B2-13, docs/api-v2.md 4.7).
 *
 * - `PUT /api/meals/{date}/{slot}/rating` 본문 `{ rating: "again" | "meh" }`: saveMealRating. 다시 부르면 바뀐다 (v2 Q38).
 * - `DELETE /api/meals/{date}/{slot}/rating` 본문 없음: clearMealRating. 평가가 없던 칸도 ok다.
 *
 * 평가할 수 있는 칸은 이번 주의 오늘·지난 점심·저녁 레시피 칸뿐이다 (v2 Q37·Q38). 그 밖은 200 + 거절 사유다
 * (past_week, future_meal, snack_not_rated, no_plan, cheat_cell, not_recipe_cell).
 * 칸은 주소에서만 가져오고(4.4와 같은 readMealPath), 본문에서는 rating만 쓴다. 오늘은 getTodayForApi로 구해 넘긴다 (7.2).
 * AI 잠금 밖이다 (B2-16 6번).
 */

import {
  clearMealRating,
  saveMealRating,
} from "../../../../../../data/meal-rating.ts";
import { getTodayForApi } from "../../../../../../data/today.ts";
import { apiJson, rejectAtApiLayer } from "../../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../../_shared/json-body.ts";
import { runApi } from "../../../../_shared/run-api.ts";
import { readMealPath } from "../meal-path.ts";

type Context = RouteContext<"/api/meals/[date]/[slot]/rating">;

export function PUT(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const meal = readMealPath(await ctx.params);
    if (meal === null) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const today = await getTodayForApi(request);
    const input = { ...meal, rating: body.body.rating };
    return apiJson(await saveMealRating(userId, input, undefined, { today }));
  });
}

export function DELETE(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const meal = readMealPath(await ctx.params);
    if (meal === null) return rejectAtApiLayer("invalid_input");
    const today = await getTodayForApi(request);
    return apiJson(await clearMealRating(userId, meal, undefined, { today }));
  });
}
