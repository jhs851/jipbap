/**
 * `PUT /api/ingredients/{ingredientId}/unit` 본문 `{ unit: "ml" | null }`: 재료 단위 바꾸기 (v3 묶음 바 B3-68, docs/api-v3.md 13.4).
 *
 * unit은 `g`·`ml`·`개`·`모`·`봉`·`스쿱`·`쪽`이거나 null(분량 없음)이다. 그 밖은 200 invalid_input.
 * 쓰는 레시피 줄의 분량을 비우고(바꾸기 전 분량은 남김), 재료의 영양 값·묶음 크기·쿠팡 1개의 양을 비우고, 레시피 영양 값을 다시 계산한다.
 * 같은 단위면 아무것도 바꾸지 않고 `changed: false`다. 재료 id가 숫자가 아니면 400 invalid_input, 없는(다른 사람의) 재료는 200 not_found.
 */
import { changeIngredientUnit } from "../../../../../data/ingredient-manage.ts";
import type { ChangeIngredientUnitResponse } from "../../../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../_shared/json-body.ts";
import { readPathId } from "../../../_shared/path-id.ts";
import { runApi } from "../../../_shared/run-api.ts";

export function PUT(
  request: Request,
  ctx: RouteContext<"/api/ingredients/[ingredientId]/unit">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const ingredientId = readPathId((await ctx.params).ingredientId);
    if (ingredientId === null) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const result: ChangeIngredientUnitResponse = await changeIngredientUnit(
      userId,
      { ingredientId, unit: body.body.unit },
    );
    return apiJson(result);
  });
}
