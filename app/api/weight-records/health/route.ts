/**
 * `POST /api/weight-records/health`: 건강 앱 몸무게·체지방률 받기 (v3 묶음 나 B3-46, docs/api-v3.md 8.5·8.6·8.15).
 *
 * - 본문 `{ rows: [{ date, weightKg?, bodyFatPct? }] }` → `{ ok: true, saved, unchanged, skipped }`.
 * - 이 주소만 본문 64 KB까지 받는다(400줄이 들어감). 넘으면 413 payload_too_large. `rows`가 배열이 아니면 400 invalid_input.
 * - ① 없음·거둠·다시 동의 전이면 403 body_consent_required. 400줄을 넘으면 200 too_many_rows이고 아무것도 저장하지 않는다.
 * - AI 켜짐과 상관없다(319행). 주소에 사용자 번호가 없어 세션의 사용자 줄만 쓴다.
 */
import { saveHealthRecords } from "../../../../data/health-records.ts";
import { getTodayForApi } from "../../../../data/today.ts";
import type { SaveHealthRecordsResponse } from "../../../../domain/api-responses.ts";
import { HEALTH_BODY_MAX_BYTES } from "../../../../domain/health-records-input.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request, HEALTH_BODY_MAX_BYTES);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const { rows } = body.body;
    if (!Array.isArray(rows)) return rejectAtApiLayer("invalid_input");
    const result = await saveHealthRecords(
      userId,
      rows,
      await getTodayForApi(request),
    );
    if (!result.ok && result.reason === "body_consent_required") {
      return rejectAtApiLayer(result.reason);
    }
    const response: SaveHealthRecordsResponse = result;
    return apiJson(response);
  });
}
