/**
 * `PUT /api/recipes/{recipeId}/hidden` 본문 `{ hidden: boolean }`: 숨기기(화면 낱말 "삭제")·되살리기 (v3 B3-21, docs/api-v3.md 5장).
 *
 * data/의 setRecipeHidden을 부르고 결과를 그대로 200으로 돌려준다 (`SetRecipeHiddenResponse`).
 * 숨긴 레시피는 레시피 목록·새로 짜기·교체 후보·외식 해제 채우기·일요일 초안에서 빠지고, 저장된 식단에는 그대로 남는다.
 * 주소의 id는 글자 그대로 넘긴다. 숫자가 아니거나 없는(다른 사람의) id는 not_found다 (active/route.ts와 같다).
 */

import { setRecipeHidden } from "../../../../../data/recipe-trash.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../_shared/json-body.ts";
import { runApi } from "../../../_shared/run-api.ts";

export function PUT(
  request: Request,
  ctx: RouteContext<"/api/recipes/[recipeId]/hidden">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const { recipeId } = await ctx.params;
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const input = { recipeId, hidden: body.body.hidden };
    return apiJson(await setRecipeHidden(userId, input));
  });
}
