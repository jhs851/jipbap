/**
 * `GET /api/recipes/trash`: 휴지통 (v3 B3-21, docs/api-v3.md 6장). 그 사람의 숨긴 레시피를 숨긴 시각이 늦은 것부터 돌려준다.
 *
 * `recipes/[recipeId]`보다 이 주소가 먼저 맞는다 (Next 동적 경로 규칙: 고정 칸이 이긴다).
 * 오늘과 상관없는 데이터라 오늘을 구하지 않는다. 캐시: DB를 읽어 요청마다 돈다.
 */

import { getRecipeTrashView } from "../../../../data/recipe-trash.ts";
import type { RecipeTrashSuccess } from "../../../../domain/api-responses.ts";
import { apiJson } from "../../_shared/api-json.ts";
import { runApi } from "../../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body: RecipeTrashSuccess = {
      ok: true,
      view: await getRecipeTrashView(userId),
    };
    return apiJson(body);
  });
}
