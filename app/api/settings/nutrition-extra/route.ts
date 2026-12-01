/**
 * `PUT /api/settings/nutrition-extra` 본문 `{ dailyCarbG, dailyFatG }`: 하루 탄수화물·지방 기준 저장 (B2-10 3번, docs/api-v2.md 5.4).
 *
 * data/의 saveCarbFatStandard를 부르고 결과를 그대로 200으로 돌려준다. 범위(탄수 30~800 g, 지방 10~300 g)를 벗어나면
 * invalid_input + 항목별 errors다. v1 설정 저장(PUT /api/settings, 웹 설정 화면)과 따로 둬서 서로 지우지 않는다 (10.1).
 * 이 기준은 보여 주기만 하고 식단 생성·판정에 쓰이지 않는다 (v2 Q10). 오늘과 상관없어 오늘을 구하지 않는다.
 */

import { saveCarbFatStandard } from "../../../../data/settings.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function PUT(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const { dailyCarbG, dailyFatG } = body.body;
    return apiJson(
      await saveCarbFatStandard(userId, { dailyCarbG, dailyFatG }),
    );
  });
}
