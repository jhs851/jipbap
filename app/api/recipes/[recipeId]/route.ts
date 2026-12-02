/**
 * 레시피 하나의 수정용 읽기와 수정 (B2-07, docs/api-v2.md 5.3).
 *
 * - `GET /api/recipes/{recipeId}`: getRecipeEditView. 없는 레시피는 200 `{ ok: false, reason: "not_found" }`다
 *   (data/의 null을 이 값으로 바꾼다. B2-07 7번).
 * - `PUT /api/recipes/{recipeId}` 본문 RecipeFormInput(재료 줄은 바뀐 뒤 전체): updateRecipe. 슬롯을 바꾸려 하면 slot_locked(L2).
 * - `DELETE /api/recipes/{recipeId}`: 휴지통의 완전 삭제 (v3 B3-22, data/recipe-trash.ts의 purgeRecipe). 숨기지 않은 레시피는 not_in_trash,
 *   쓰인 적 있는 레시피는 recipe_in_use (docs/api-v3.md 5.2).
 *
 * 주소의 id는 글자 그대로 data/에 넘긴다. 숫자가 아닌 id("abc")도 400이 아니라 not_found다. v1 함수가 그렇게 판단하고,
 * 웹의 레시피 주소도 같은 경우를 "없는 레시피"로 보인다 (5.3). 본문의 recipeId는 쓰지 않고 주소의 값이 이긴다.
 */

import { purgeRecipe } from "../../../../data/recipe-trash.ts";
import { getRecipeEditView, updateRecipe } from "../../../../data/recipes.ts";
import type {
  PurgeRecipeResponse,
  RecipeEditResponse,
} from "../../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

type Context = RouteContext<"/api/recipes/[recipeId]">;

export function GET(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const { recipeId } = await ctx.params;
    const view = await getRecipeEditView(userId, recipeId);
    const body: RecipeEditResponse =
      view === null ? { ok: false, reason: "not_found" } : { ok: true, view };
    return apiJson(body);
  });
}

export function PUT(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const { recipeId } = await ctx.params;
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    return apiJson(await updateRecipe(userId, { ...body.body, recipeId }));
  });
}

export function DELETE(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const { recipeId } = await ctx.params;
    const body: PurgeRecipeResponse = await purgeRecipe(userId, { recipeId });
    return apiJson(body);
  });
}
