/**
 * `POST /api/body-profile/recommendation/apply`: 공식 추천을 하루 기준에 저장 (v3 묶음 나 B3-43, docs/api-v3.md 8.5·8.6·8.13).
 *
 * 승인된 사용자만 부른다(runApi). AI 검사가 없다.
 * - 본문 `{ kcal, proteinG }`(화면에 보인 값, JSON 정수). 아니면 400 invalid_input.
 * - 서버가 다시 계산해 같으면 설정의 하루 칼로리·단백질에 저장하고 `{ ok: true }`. 치팅 칸과 저장된 식단은 그대로다.
 * - 다르면 200 recommendation_changed(+ 새 view), 저장 불가면 200 recommendation_out_of_range,
 *   추천을 내지 못하면 200 no_body_profile · no_current_weight · age_out_of_range. 모두 아무것도 저장하지 않는다.
 */
import { applyBodyRecommendation } from "../../../../../data/body-recommendation.ts";
import { getTodayForApi } from "../../../../../data/today.ts";
import type { ApplyBodyRecommendationResponse } from "../../../../../domain/api-responses.ts";
import { parseBodyRecommendationApplyInput } from "../../../../../domain/body-recommendation.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../_shared/json-body.ts";
import { runApi } from "../../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const input = parseBodyRecommendationApplyInput(body.body);
    if (input === null) return rejectAtApiLayer("invalid_input");
    const response: ApplyBodyRecommendationResponse =
      await applyBodyRecommendation(
        userId,
        input,
        await getTodayForApi(request),
      );
    return apiJson(response);
  });
}
