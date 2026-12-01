/**
 * `GET /api/remembered-meals`: 오늘이 든 주부터 뒤의 기억해 둔 일정을 주마다 (B-7, docs/api-v2.md 4.8).
 *
 * 기억은 4주 뒤의 주까지 생기므로(B-7), 앱이 보고 있지 않은 주의 기억을 알리는 데 쓴다 (화면 명세(v2) 22.5
 * "다른 주에도 기억해 둔 일정이 있습니다"). 한 주만 볼 때는 `GET /api/weeks/{weekStart}/remembered-meals` 그대로다.
 */

import { getUpcomingRememberedMeals } from "../../../data/remembered-meals.ts";
import { getTodayForApi } from "../../../data/today.ts";
import type { UpcomingRememberedMealsSuccess } from "../../../domain/api-responses.ts";
import { apiJson } from "../_shared/api-json.ts";
import { runApi } from "../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const today = await getTodayForApi(request);
    const body: UpcomingRememberedMealsSuccess = {
      ok: true,
      view: await getUpcomingRememberedMeals(userId, undefined, { today }),
    };
    return apiJson(body);
  });
}
