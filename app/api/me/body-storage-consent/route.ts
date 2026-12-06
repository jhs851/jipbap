/**
 * `POST·DELETE /api/me/body-storage-consent`: ① 몸 정보 저장 동의와 거두기 (v3 묶음 나 B3-40, docs/api-v3.md 8.2·8.5).
 *
 * 승인된 사용자만 부른다(runApi). AI 켜짐과 상관없다 — AI가 꺼진 사람도 몸 정보 화면을 쓴다(319행).
 * - POST `{ version }`: 앱이 보여 준 ① 문구 버전. 받는 버전(domain/body-consent-versions.ts)이 아니면 400 invalid_input이고 남기지 않는다.
 *   B3-47 전에는 받는 목록이 비어 있어 늘 invalid_input이다(운영에서 몸 정보 저장이 켜지지 않음, 공통 사실 5).
 * - DELETE: ①을 거둔다. 그 사람의 몸 정보·몸무게 기록을 지우고 ②도 거둔다(data/body-consent.ts). 동의가 없어도 ok.
 */
import {
  agreeToBodyStorageConsent,
  withdrawBodyStorageConsent,
} from "../../../../data/body-consent.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const result = await agreeToBodyStorageConsent(userId, body.body.version);
    if (!result.ok) return rejectAtApiLayer(result.reason);
    return apiJson(result);
  });
}

export function DELETE(request: Request): Promise<Response> {
  return runApi(request, async (userId) =>
    apiJson(await withdrawBodyStorageConsent(userId)),
  );
}
