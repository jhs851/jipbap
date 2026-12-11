/**
 * `POST·DELETE /api/me/assistant-log-consent`: 말로 시키기 기록 동의 켜기·끄기 (v3 묶음 바 B3-75, docs/api-v3.md 19.5).
 *
 * 승인된 사용자만 부른다(runApi). AI 검사는 켤 때만 한다 — 끄기는 AI가 꺼졌어도 된다.
 * - POST `{ version }`: AI 켜짐(403 ai_disabled) → AI 첫 사용 동의(403 ai_consent_required) → 받는 버전(400 invalid_input). 거절이면 남기지 않는다.
 *   D3-38 문구 전에는 받는 버전이 없어 늘 400 invalid_input이다(★21).
 * - DELETE: 동의를 거두고 그 사람의 기록을 모두 지운다(지운 일을 남김). 동의가 없어도 ok.
 */
import {
  agreeToAssistantLogConsent,
  withdrawAssistantLogConsent,
} from "../../../../data/assistant-log-consent.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const result = await agreeToAssistantLogConsent(userId, body.body.version);
    if (!result.ok) return rejectAtApiLayer(result.reason);
    return apiJson(result);
  });
}

export function DELETE(request: Request): Promise<Response> {
  return runApi(request, async (userId) =>
    apiJson(await withdrawAssistantLogConsent(userId)),
  );
}
