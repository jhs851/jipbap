/**
 * `GET /api/body-profile/recommendation`: 공식 추천·다시 계산 (v3 묶음 나 B3-43, docs/api-v3.md 8.5·8.6·8.13).
 *
 * 승인된 사용자만 부른다(runApi). AI 검사가 없다 — AI가 꺼진 사람도 쓰고, AI 서비스는 불리지 않는다(B3-43 8번).
 * - 성공: `{ ok: true, view: { kcal, proteinG, bmr, warnings, savable, remeasureBmr, goalReached, currentWeight, staleWeight, disclaimer } }`.
 * - 추천을 내지 못함: 200 `no_body_profile` · `no_current_weight` · `age_out_of_range`(+ age).
 * 아무것도 저장하지 않는다. "추천"과 "다시 계산"은 같은 주소다(지금 몸무게와 남은 날로 계산, Q-T3-6 A).
 */
import { getBodyRecommendation } from "../../../../data/body-recommendation.ts";
import { getTodayForApi } from "../../../../data/today.ts";
import type { BodyRecommendationResponse } from "../../../../domain/api-responses.ts";
import { apiJson } from "../../_shared/api-json.ts";
import { runApi } from "../../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body: BodyRecommendationResponse = await getBodyRecommendation(
      userId,
      await getTodayForApi(request),
    );
    return apiJson(body);
  });
}
