/**
 * `GET·PUT /api/body-profile`: 몸 정보 읽기와 저장 (v3 묶음 나 B3-41, docs/api-v3.md 8.5·8.6).
 *
 * 승인된 사용자만 부른다(runApi). AI 켜짐과 상관없다 — AI가 꺼진 사람도 몸 정보 화면을 쓴다(319행).
 * - GET: `{ ok: true, view: { profile, currentWeight, staleWeight } }`. ① 없음·거둠이면 모두 null (거절하지 않음).
 * - PUT: 몸 정보 칸 전부 → `{ ok: true }`. 오늘(한국 날짜) 몸무게 기록(직접)도 쓴다.
 *   ① 없음·거둠·다시 동의 전이면 403 body_consent_required, 칸 오류면 200 invalid_input + errors. 둘 다 아무것도 저장하지 않는다.
 */
import {
  getBodyProfileView,
  saveBodyProfile,
} from "../../../data/body-profile.ts";
import { getTodayForApi } from "../../../data/today.ts";
import type {
  BodyProfileSuccess,
  SaveBodyProfileResponse,
} from "../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../_shared/api-json.ts";
import { readJsonObjectBody } from "../_shared/json-body.ts";
import { runApi } from "../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body: BodyProfileSuccess = {
      ok: true,
      view: await getBodyProfileView(userId, await getTodayForApi(request)),
    };
    return apiJson(body);
  });
}

export function PUT(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const result = await saveBodyProfile(
      userId,
      body.body,
      await getTodayForApi(request),
    );
    if (!result.ok && result.reason === "body_consent_required") {
      return rejectAtApiLayer(result.reason);
    }
    const response: SaveBodyProfileResponse = result;
    return apiJson(response);
  });
}
