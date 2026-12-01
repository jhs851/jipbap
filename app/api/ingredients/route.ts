/**
 * `GET /api/ingredients`: 레시피 폼의 재료 선택 칸에 넣을 재료 전부 (B2-07, docs/api-v2.md 5.3).
 *
 * 웹 레시피 폼과 같은 data/ 함수(getRecipeFormIngredients)의 결과를 `view`에 싣는다.
 * 재료마다 카테고리, 단위, 분량을 정하지 않는 품목인지, 지금 쿠팡 검색어가 들어 있다.
 * 캐시: DB를 읽어 요청마다 돈다 (6장).
 */

import { getRecipeFormIngredients } from "../../../data/recipes.ts";
import type { RecipeFormIngredientsSuccess } from "../../../domain/api-responses.ts";
import { apiJson } from "../_shared/api-json.ts";
import { runApi } from "../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body: RecipeFormIngredientsSuccess = {
      ok: true,
      view: await getRecipeFormIngredients(userId),
    };
    return apiJson(body);
  });
}
