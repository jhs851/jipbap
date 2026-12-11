/**
 * `GET /api/ingredients/{ingredientId}/delete-preview`: 재료 지우기 미리 보기 (v3 묶음 바 B3-67 2번, docs/api-v3.md 13.3).
 *
 * 아무것도 바꾸지 않는다. 쓰는 레시피마다 지금 영양 값과 다시 계산할 값(★16), 그대로 둘 레시피(★17), 이 재료 하나만 든 레시피(★12),
 * 함께 지워지는 것이 온다. 재료 id가 숫자가 아니면 400 invalid_input, 없는(다른 사람의) 재료는 200 not_found.
 */
import { getIngredientDeletePreview } from "../../../../../data/ingredient-manage.ts";
import type { IngredientDeletePreviewResponse } from "../../../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { readPathId } from "../../../_shared/path-id.ts";
import { runApi } from "../../../_shared/run-api.ts";

export function GET(
  request: Request,
  ctx: RouteContext<"/api/ingredients/[ingredientId]/delete-preview">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const ingredientId = readPathId((await ctx.params).ingredientId);
    if (ingredientId === null) return rejectAtApiLayer("invalid_input");
    const view = await getIngredientDeletePreview(userId, ingredientId);
    const body: IngredientDeletePreviewResponse =
      view === null ? { ok: false, reason: "not_found" } : { ok: true, view };
    return apiJson(body);
  });
}
