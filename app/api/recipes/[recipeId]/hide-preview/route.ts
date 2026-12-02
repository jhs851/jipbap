/**
 * `GET /api/recipes/{recipeId}/hide-preview`: 숨기기(화면 "삭제") 확인 창의 기준 조합 수 (v3 B3-22 4번, docs/api-v3.md 5.2).
 *
 * `{ ok: true, view: { current, afterHide } }`. 지금 값과 그 레시피를 숨긴 뒤 값이고, 아무것도 바꾸지 않는다.
 * 없는(다른 사람의) 레시피·숫자가 아닌 id는 200 not_found다 ([recipeId]/route.ts의 GET과 같다).
 * 그 사람의 지금 하루 기준으로 센다. 앱은 5초 안에 답이 없으면 숫자 없이 묻는다 (화면 명세(v3) 36.1).
 */

import { getHidePreview } from "../../../../../data/recipe-trash.ts";
import type { HidePreviewResponse } from "../../../../../domain/api-responses.ts";
import { apiJson } from "../../../_shared/api-json.ts";
import { runApi } from "../../../_shared/run-api.ts";

export function GET(
  request: Request,
  ctx: RouteContext<"/api/recipes/[recipeId]/hide-preview">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const { recipeId } = await ctx.params;
    const view = await getHidePreview(userId, recipeId);
    const body: HidePreviewResponse =
      view === null ? { ok: false, reason: "not_found" } : { ok: true, view };
    return apiJson(body);
  });
}
