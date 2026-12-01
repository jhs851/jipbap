/**
 * 설정 읽기와 저장 (B2-08, docs/api-v2.md 5.4).
 *
 * - `GET /api/settings`: getSettingsView. 하루 칼로리·단백질 기준, 치팅 요일·끼니, 싫어하는 재료 문장(B2-12).
 * - `PUT /api/settings` 본문 `{ dailyKcal, dailyProteinG, cheatWeekday, cheatSlot }`: saveSettings.
 *   허용 범위(L3)·치팅 끼니(점심·저녁, v1 Q11)를 벗어나면 저장하지 않고 200 invalid_input + 항목별 errors다.
 *
 * PUT은 v1 네 항목만 골라 넘긴다. 본문의 다른 항목은 쓰지 않는다. v2에 생기는 설정(D1 싫어하는 재료 문장,
 * 탄수·지방 기준)은 따로 저장하는 API(disliked-ingredients/route.ts 등)를 두고, 이 요청이 그 값을 지우거나 바꾸지 않게 한다 (5.4, B2-10 3번, B2-12 3번).
 * 웹 설정 화면과 같은 data/ 함수를 부른다. 오늘과 상관없어 오늘을 구하지 않는다.
 */

import { getSettingsView, saveSettings } from "../../../data/settings.ts";
import type { SettingsSuccess } from "../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../_shared/api-json.ts";
import { readJsonObjectBody } from "../_shared/json-body.ts";
import { runApi } from "../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body: SettingsSuccess = {
      ok: true,
      view: await getSettingsView(userId),
    };
    return apiJson(body);
  });
}

export function PUT(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const { dailyKcal, dailyProteinG, cheatWeekday, cheatSlot } = body.body;
    return apiJson(
      await saveSettings(userId, {
        dailyKcal,
        dailyProteinG,
        cheatWeekday,
        cheatSlot,
      }),
    );
  });
}
