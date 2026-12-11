/**
 * `GET /api/ingredients/{ingredientId}/unit-preview?unit=ml`: 단위 바꾸기 미리 보기 (v3 묶음 바 B3-68 2번, docs/api-v3.md 13.4).
 *
 * unit은 `g`·`ml`·`개`·`모`·`봉`·`스쿱`·`쪽`, 분량 없음은 `none`이다. 목록에 없거나 빠졌으면 200 invalid_input이다.
 * 아무것도 바꾸지 않는다. 재료 id가 숫자가 아니면 400 invalid_input, 없는(다른 사람의) 재료는 200 not_found.
 */
import { getUnitChangePreview } from "../../../../../data/ingredient-manage.ts";
import type { UnitChangePreviewResponse } from "../../../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { readPathId } from "../../../_shared/path-id.ts";
import { runApi } from "../../../_shared/run-api.ts";

export function GET(
  request: Request,
  ctx: RouteContext<"/api/ingredients/[ingredientId]/unit-preview">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const ingredientId = readPathId((await ctx.params).ingredientId);
    if (ingredientId === null) return rejectAtApiLayer("invalid_input");
    const unit = new URL(request.url).searchParams.get("unit");
    const body: UnitChangePreviewResponse = await getUnitChangePreview(
      userId,
      ingredientId,
      unit ?? undefined,
    );
    return apiJson(body);
  });
}
