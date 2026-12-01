/**
 * `PUT /api/settings/disliked-ingredients` 본문 `{ text }`: 싫어하는 재료 문장 저장 (B2-12, docs/api-v2.md 5.4).
 *
 * data/의 saveDislikedIngredients를 부르고 결과를 그대로 200으로 돌려준다. 빈 문장도 저장되고,
 * 글자가 아니거나 500자를 넘으면 invalid_input + errors(field "text")다.
 * v1 설정 저장(PUT /api/settings, 웹 설정 화면)과 따로 둬서 서로 지우지 않는다 (10.1).
 * 이 문장은 식단 생성에 쓰이지 않는다 (v2 Q21, Q32). 오늘과 상관없어 오늘을 구하지 않는다.
 */

import { saveDislikedIngredients } from "../../../../data/settings.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function PUT(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    return apiJson(
      await saveDislikedIngredients(userId, { text: body.body.text }),
    );
  });
}
