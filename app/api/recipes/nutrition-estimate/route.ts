/**
 * `POST /api/recipes/nutrition-estimate` 본문 `{ ingredients: RecipeLineInput[] }`: 재료로 계산 (B2-27, docs/api-v2.md 5.3).
 *
 * 레시피 폼의 재료 줄을 그대로 보내면, 재료 영양 × 분량의 합계(kcal·단백질·탄수·지방, 정수)와
 * 분량이 없어 뺀 재료·영양 값이 없어 뺀 재료 목록이 온다. 아직 저장하지 않은 새 재료는 줄의 nutrition 값으로 계산한다.
 * 아무것도 저장하지 않는다. AI를 부르지 않으므로 AI 잠금과 상관없다.
 * 쓰기가 아니라 계산이지만 본문이 있어 POST다 (2.4의 Content-Type·크기 검사를 똑같이 한다).
 */

import { estimateRecipeFormNutrition } from "../../../../data/recipes.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    return apiJson(
      await estimateRecipeFormNutrition(userId, {
        ingredients: body.body.ingredients,
      }),
    );
  });
}
