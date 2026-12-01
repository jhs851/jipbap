/**
 * `GET /api/staples`: 설정 화면의 상시 재고 품목 카드 (B2-08, docs/api-v2.md 5.4).
 *
 * 웹 설정 화면과 같은 data/ 함수(getStapleSettingsView)의 결과를 `view`에 싣는다.
 * 상시 재고 품목(해제할 수 없는 5개가 먼저, removable: false)과 추가할 수 있는 재료 목록이 들어 있다.
 * 캐시: DB를 읽어 요청마다 돈다 (6장).
 */

import { getStapleSettingsView } from "../../../data/staples.ts";
import type { StapleSettingsSuccess } from "../../../domain/api-responses.ts";
import { apiJson } from "../_shared/api-json.ts";
import { runApi } from "../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body: StapleSettingsSuccess = {
      ok: true,
      view: await getStapleSettingsView(userId),
    };
    return apiJson(body);
  });
}
