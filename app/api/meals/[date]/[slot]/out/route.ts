/**
 * 외식·스킵 표시와 해제 (B2-05, docs/api-v2.md 4.5·4.6).
 *
 * - `PUT /api/meals/{date}/{slot}/out` 본문 `{ kind: "eat_out" | "skip" }`: saveMealOut. 그 칸만 비워져
 *   장보기에서 그 칸에만 쓰이던 재료가 빠진다 (SPEC 규칙 7).
 * - `DELETE /api/meals/{date}/{slot}/out` 본문 없음: releaseMealOut. 규칙을 지키는 레시피가 자동으로 들어가고,
 *   넣을 레시피가 없으면 no_recipe_fits로 거절되며 칸은 외식·스킵 그대로다 (v1 Q8).
 *
 * 웹 식단 화면과 같은 data/ 함수를 부르고 결과를 그대로 200으로 돌려준다. 칸은 주소에서만 가져온다.
 * kind의 모양 검사는 data/가 한다 (200 invalid_input). 오늘은 getTodayForApi로 구해 넘긴다 (7.2).
 */

import {
  releaseMealOut,
  saveMealOut,
} from "../../../../../../data/meal-change.ts";
import { getTodayForApi } from "../../../../../../data/today.ts";
import { apiJson, rejectAtApiLayer } from "../../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../../_shared/json-body.ts";
import { runApi } from "../../../../_shared/run-api.ts";
import { readMealPath } from "../meal-path.ts";

type Context = RouteContext<"/api/meals/[date]/[slot]/out">;

export function PUT(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const meal = readMealPath(await ctx.params);
    if (meal === null) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const today = await getTodayForApi(request);
    const input = { ...meal, kind: body.body.kind };
    return apiJson(await saveMealOut(userId, input, undefined, { today }));
  });
}

export function DELETE(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const meal = readMealPath(await ctx.params);
    if (meal === null) return rejectAtApiLayer("invalid_input");
    const today = await getTodayForApi(request);
    return apiJson(await releaseMealOut(userId, meal, undefined, { today }));
  });
}
