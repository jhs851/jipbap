/**
 * 재료 하나 (v3 묶음 바 C-9, docs/api-v3.md 13.2·13.3).
 *
 * - `GET /api/ingredients/{ingredientId}`: 재료 화면(58.3). 쓰는 레시피(휴지통 포함)와 그 줄의 분량 상태, 영양·쿠팡 상품·묶음 크기.
 * - `DELETE /api/ingredients/{ingredientId}`: 재료 지우기 (B3-67). 쓰는 레시피 줄에서 빼고, 그 레시피들의 영양 값을 다시 계산하고,
 *   재료와 쿠팡 상품·상시 재고·"집에 있음" 표시를 한 번에 지운다. 이 재료 하나만 든 레시피가 있으면 only_ingredient.
 * - 재료 id가 양의 정수 숫자가 아니면 400 invalid_input이다 (같은 폴더의 coupang-product와 같다). 없는(다른 사람의) 재료는 200 not_found.
 */
import {
  deleteIngredient,
  getIngredientDetail,
} from "../../../../data/ingredient-manage.ts";
import type {
  DeleteIngredientResponse,
  IngredientDetailResponse,
} from "../../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readPathId } from "../../_shared/path-id.ts";
import { runApi } from "../../_shared/run-api.ts";

type Context = RouteContext<"/api/ingredients/[ingredientId]">;

export function GET(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const ingredientId = readPathId((await ctx.params).ingredientId);
    if (ingredientId === null) return rejectAtApiLayer("invalid_input");
    const view = await getIngredientDetail(userId, ingredientId);
    const body: IngredientDetailResponse =
      view === null ? { ok: false, reason: "not_found" } : { ok: true, view };
    return apiJson(body);
  });
}

export function DELETE(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const ingredientId = readPathId((await ctx.params).ingredientId);
    if (ingredientId === null) return rejectAtApiLayer("invalid_input");
    const body: DeleteIngredientResponse = await deleteIngredient(userId, {
      ingredientId,
    });
    return apiJson(body);
  });
}
