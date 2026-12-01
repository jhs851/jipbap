/**
 * `PUT /api/settings/rating-reminders` 본문 `{ lunch: { enabled, time }, dinner: { enabled, time } }`:
 * 끼니 뒤 평가 요청 알림의 켜짐과 시각 저장 (B2-35, v2 Q39 B, docs/api-v2.md 5.4).
 *
 * data/의 saveRatingReminders를 부르고 결과를 그대로 200으로 돌려준다. 30분 단위, 점심 11:00 ~ 16:00,
 * 저녁 18:00 ~ 23:30(한국 시간)이 아니면 invalid_input + 항목별 errors다. 다른 설정 저장과 따로 둬서 서로 지우지 않는다.
 * 읽기는 GET /api/settings의 ratingReminders다. 알림은 앱이 로컬로 예약한다.
 */

import { saveRatingReminders } from "../../../../data/settings.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function PUT(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const { lunch, dinner } = body.body;
    return apiJson(await saveRatingReminders(userId, { lunch, dinner }));
  });
}
