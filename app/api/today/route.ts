/**
 * `GET /api/today`: 서버의 오늘(한국 날짜)과 그 주의 월요일 (B2-01 1번, docs/api-v2.md 3장).
 *
 * 앱과 확장은 폰·PC 시계가 아니라 이 값을 오늘로 쓴다 (v1 S4). E2E·앱 테스트에서 오늘을 고정하면
 * 이 값도 고정된다 (B2-01 4번, data/today.ts의 getTodayForApi).
 *
 * 캐시: Cache Components에서 GET Route Handler는 요청 값이나 시계를 읽지 않으면 빌드 때 굳는다.
 * getTodayForApi가 맨 먼저 `await io()`를 불러 요청마다 돈다 (Next 16.4.6 문서 15-route-handlers.md
 * "With Cache Components", 04-functions/io.md).
 */

import { getTodayForApi } from "../../../data/today.ts";
import type { TodaySuccess } from "../../../domain/api-responses.ts";
import { weekStartOf } from "../../../domain/date.ts";
import { apiJson } from "../_shared/api-json.ts";
import { runPublicApi } from "../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runPublicApi(request, async () => {
    const today = await getTodayForApi(request);
    const body: TodaySuccess = {
      ok: true,
      today,
      weekStart: weekStartOf(today),
    };
    return apiJson(body);
  });
}
