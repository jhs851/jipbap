/**
 * 두 끼 레시피의 남은 끼니 고르기·옮기기 (v3 B3-26, docs/api-v3.md 7.2). 주소의 칸은 처음 끼니 칸이다.
 *
 * - `GET /api/meals/{date}/{slot}/leftover`: getLeftoverTargets. 넣을 수 있는 칸 목록(경고·거절 사유 포함)과 지금 남은 끼니 칸.
 * - `PUT /api/meals/{date}/{slot}/leftover` 본문 `{ targetDate, targetSlot }`: placeLeftover. 넣거나 옮긴다.
 *
 * 결과는 data/ 함수의 값 그대로 200이다. 칸은 주소에서만, 넣을 칸은 본문에서만 가져온다 (본문 모양 검사는 data/가 한다).
 */

import {
  getLeftoverTargets,
  placeLeftover,
} from "../../../../../../data/leftover.ts";
import { getTodayForApi } from "../../../../../../data/today.ts";
import { apiJson, rejectAtApiLayer } from "../../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../../_shared/json-body.ts";
import { runApi } from "../../../../_shared/run-api.ts";
import { readMealPath } from "../meal-path.ts";

type Context = RouteContext<"/api/meals/[date]/[slot]/leftover">;

export function GET(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const meal = readMealPath(await ctx.params);
    if (meal === null) return rejectAtApiLayer("invalid_input");
    const today = await getTodayForApi(request);
    return apiJson(
      await getLeftoverTargets(userId, meal, undefined, { today }),
    );
  });
}

export function PUT(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const meal = readMealPath(await ctx.params);
    if (meal === null) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const today = await getTodayForApi(request);
    const input = {
      ...meal,
      targetDate: body.body.targetDate,
      targetSlot: body.body.targetSlot,
    };
    return apiJson(await placeLeftover(userId, input, undefined, { today }));
  });
}
