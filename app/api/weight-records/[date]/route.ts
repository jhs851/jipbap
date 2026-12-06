/**
 * `PUT·DELETE /api/weight-records/{date}`: 그날의 몸무게 기록 넣기·고치기·지우기 (v3 묶음 나 B3-41 4번, docs/api-v3.md 8.5·8.6).
 *
 * - 날짜 모양이 틀리면(`2026-13-01`, `abc`) 400 invalid_input.
 * - PUT `{ weightKg, skeletalMuscleKg? }` → `{ ok: true }`. 날짜마다 한 줄(같은 날은 고침), 출처는 직접.
 *   ① 없음·거둠·다시 동의 전이면 403 body_consent_required, 칸 오류(미래 날짜는 date의 future_date)면 200 invalid_input + errors.
 * - DELETE → `{ ok: true }`. 없는 날짜·남의 날짜도 ok이고 남의 줄은 그대로다. ①을 보지 않는다(자기 기록 지우기는 늘 된다).
 */
import {
  deleteWeightRecord,
  saveWeightRecord,
} from "../../../../data/body-profile.ts";
import { getTodayForApi } from "../../../../data/today.ts";
import type { SaveWeightRecordResponse } from "../../../../domain/api-responses.ts";
import { isDateString } from "../../../../domain/date.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

type Context = RouteContext<"/api/weight-records/[date]">;

export function PUT(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const { date } = await ctx.params;
    if (!isDateString(date)) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const result = await saveWeightRecord(
      userId,
      date,
      body.body,
      await getTodayForApi(request),
    );
    if (!result.ok && result.reason === "body_consent_required") {
      return rejectAtApiLayer(result.reason);
    }
    const response: SaveWeightRecordResponse = result;
    return apiJson(response);
  });
}

export function DELETE(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const { date } = await ctx.params;
    if (!isDateString(date)) return rejectAtApiLayer("invalid_input");
    return apiJson(await deleteWeightRecord(userId, date));
  });
}
