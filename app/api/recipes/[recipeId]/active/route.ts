/**
 * `PUT /api/recipes/{recipeId}/active` 본문 `{ isActive: boolean }`: 비활성화·다시 활성화 (B2-07, docs/api-v2.md 5.3).
 *
 * 웹 레시피 화면과 같은 data/ 함수(setRecipeActive)를 부르고 결과를 그대로 200으로 돌려준다.
 * 비활성 레시피는 다음 새로 짜기와 교체 후보에서 빠지고, 저장된 식단에는 그대로 남는다 (v1 S5).
 * 주소의 id는 글자 그대로 넘긴다. 숫자가 아니거나 없는 id는 not_found다 ([recipeId]/route.ts와 같다).
 */

import { setRecipeActive } from "../../../../../data/recipes.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../_shared/json-body.ts";
import { runApi } from "../../../_shared/run-api.ts";

export function PUT(
  request: Request,
  ctx: RouteContext<"/api/recipes/[recipeId]/active">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const { recipeId } = await ctx.params;
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const input = { recipeId, isActive: body.body.isActive };
    return apiJson(await setRecipeActive(userId, input));
  });
}
