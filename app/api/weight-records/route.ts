/**
 * `GET /api/weight-records`: 몸무게 기록 목록 (v3 묶음 나 B3-41 4번, docs/api-v3.md 8.5).
 * 최신순, 줄마다 출처(직접·건강 앱). ① 없음·거둠이면 빈 목록 (거절하지 않음). AI 켜짐과 상관없다.
 */
import { listWeightRecords } from "../../../data/body-profile.ts";
import type { WeightRecordListSuccess } from "../../../domain/api-responses.ts";
import { apiJson } from "../_shared/api-json.ts";
import { runApi } from "../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body: WeightRecordListSuccess = {
      ok: true,
      view: await listWeightRecords(userId),
    };
    return apiJson(body);
  });
}
