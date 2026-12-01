/**
 * `POST·DELETE /api/me/ai-consent`: AI 첫 사용 동의와 거두기 (v3 B3-13·14, docs/api-v3.md 3.2, 설계 7.1).
 *
 * 승인된 사용자만 부른다(runApi). AI 켜짐과 상관없이 동의·거두기를 받는다(동의는 AI 켜짐과 따로 남는다, B3-14 3번).
 * - POST `{ version }`: 앱이 보여 준 문구 버전. 받는 버전(domain/ai-consent.ts)이 아니면 400 invalid_input이고 남기지 않는다.
 * - DELETE: 동의를 거둔다. 다음 AI 요청부터 403 ai_consent_required. 동의가 없어도 ok.
 */
import {
  agreeToAiConsent,
  withdrawAiConsent,
} from "../../../../data/ai-consent.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const result = await agreeToAiConsent(userId, body.body.version);
    if (!result.ok) return rejectAtApiLayer(result.reason);
    return apiJson(result);
  });
}

export function DELETE(request: Request): Promise<Response> {
  return runApi(request, async (userId) =>
    apiJson(await withdrawAiConsent(userId)),
  );
}
