/**
 * `GET /api/week-to-show?week=&day=&pickedOn=`: 보여줄 주와 골라져 있을 날짜 (B2-01 2번, docs/api-v2.md 3장).
 *
 * v1 웹 식단 화면과 같은 함수(domain/week-to-show.ts의 resolveWeekToShow·resolveDayToShow)에 서버의 오늘을 넣는다.
 * - week: 보던 주, day: 고른 요일의 날짜, pickedOn: 그 값을 고른 날. 웹 주소의 week·day·on과 같은 뜻이다.
 * - 세 값은 모두 생략할 수 있다. 모양이 틀려도 거절하지 않고 오늘 주·오늘로 돌아간다 (v1과 같다).
 *   pickedOn이 오늘이 아니면 날짜가 바뀐 것으로 보고 오늘 주를 보여 준다 (F5).
 *
 * 캐시: getTodayForApi가 `await io()`를 불러 요청마다 돈다 (today/route.ts와 같다).
 */

import { getTodayForApi } from "../../../data/today.ts";
import type { WeekToShowSuccess } from "../../../domain/api-responses.ts";
import {
  resolveDayToShow,
  resolveWeekToShow,
} from "../../../domain/week-to-show.ts";
import { apiJson } from "../_shared/api-json.ts";
import { runPublicApi } from "../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runPublicApi(request, async () => {
    const today = await getTodayForApi(request);
    const query = new URL(request.url).searchParams;
    const pickedOn = query.get("pickedOn");
    const weekStart = resolveWeekToShow({
      weekInUrl: query.get("week"),
      pickedOn,
      today,
    });
    const day = resolveDayToShow({
      weekStart,
      dayInUrl: query.get("day"),
      pickedOn,
      today,
    });
    const body: WeekToShowSuccess = { ok: true, today, weekStart, day };
    return apiJson(body);
  });
}
