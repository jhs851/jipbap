/**
 * `POST·DELETE /api/me/body-ai-consent`: ② 몸 정보 AI 전송 동의와 거두기 (v3 묶음 나 B3-40, docs/api-v3.md 8.2·8.5·8.6).
 *
 * 승인된 사용자만 부른다(runApi). AI 검사는 동의할 때만 한다 — 거두기는 AI가 꺼졌어도 된다.
 * - POST `{ version }`: ① 유효가 먼저(아니면 403 body_consent_required), 그다음 AI 켜짐(403 ai_disabled)과
 *   AI 첫 사용 동의(403 ai_consent_required), 마지막으로 받는 버전(아니면 400 invalid_input). 거절이면 남기지 않는다.
 * - DELETE: ②만 거둔다. 몸 정보·몸무게 기록은 그대로다. 동의가 없어도 ok.
 */
import {
  agreeToBodyAiConsent,
  withdrawBodyAiConsent,
} from "../../../../data/body-consent.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const result = await agreeToBodyAiConsent(userId, body.body.version);
    if (!result.ok) return rejectAtApiLayer(result.reason);
    return apiJson(result);
  });
}

export function DELETE(request: Request): Promise<Response> {
  return runApi(request, async (userId) =>
    apiJson(await withdrawBodyAiConsent(userId)),
  );
}
