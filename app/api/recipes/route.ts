/**
 * 레시피 목록과 추가 (B2-07, docs/api-v2.md 5.3).
 *
 * - `GET /api/recipes`: getRecipeListView. 점심·저녁·간식 묶음 3개, 레시피마다 이름·주 단백질·칼로리·단백질·활성 여부.
 *   비활성 레시피도 들어 있다. view.targetRanges에 끼니별 목표 범위(B2-40, SPEC 2장 고정값)가 함께 온다.
 * - `POST /api/recipes` 본문 RecipeFormInput: addRecipe. 항목별·재료 줄별 오류는 data/가 200 invalid_input + errors로 돌려준다.
 *   새 재료 줄(kind: "new")의 쿠팡 검색어나 기존 재료 줄의 검색어 고치기는 장보기 링크에 바로 쓰인다 (v1 Q10).
 *
 * 웹 레시피 화면과 같은 data/ 함수를 부르고 결과를 그대로 돌려준다. 오늘과 상관없는 데이터라 오늘을 구하지 않는다.
 * 캐시: GET도 DB를 읽어 요청마다 돈다 (6장).
 */

import { addRecipe, getRecipeListView } from "../../../data/recipes.ts";
import type { RecipeListSuccess } from "../../../domain/api-responses.ts";
import {
  IDEMPOTENCY_KEY_HEADER,
  readIdempotencyKey,
} from "../../../domain/idempotency-key.ts";
import { MEAL_TARGET_RANGES } from "../../../domain/meal-target-range.ts";
import { apiJson, rejectAtApiLayer } from "../_shared/api-json.ts";
import { readJsonObjectBody } from "../_shared/json-body.ts";
import { runApi } from "../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body: RecipeListSuccess = {
      ok: true,
      // 끼니별 목표 범위 (B-3, B2-40): 앱이 SPEC 값을 따로 들고 있지 않게 서버가 준다
      view: {
        ...(await getRecipeListView(userId)),
        targetRanges: MEAL_TARGET_RANGES,
      },
    };
    return apiJson(body);
  });
}

export function POST(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    // 선택 머리글 Idempotency-Key: 같은 키로 이미 만든 레시피가 있으면 그 결과를 돌려준다 (5.3)
    const key = readIdempotencyKey(request.headers.get(IDEMPOTENCY_KEY_HEADER));
    if (key === "invalid") return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    return apiJson(
      await addRecipe(userId, body.body, undefined, { idempotencyKey: key }),
    );
  });
}
