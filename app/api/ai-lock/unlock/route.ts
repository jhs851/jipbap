/**
 * `POST /api/ai-lock/unlock` 본문 `{ code }`: AI 잠금 풀기 (B2-16 1·7번, docs/api-v2.md 9.1·9.3).
 *
 * - 맞는 코드면 200 `{ ok: true, unlockKey }`. 앱은 unlockKey를 기기의 보안 저장소에 두고 AI API에 보낸다 (코드는 저장하지 않는다).
 * - 틀린 코드면 200 `{ ok: false, reason: "wrong_code" }` (규칙에 따른 거절).
 * - 최근 10분 동안 10번 틀렸으면 429 `{ ok: false, reason: "too_many_attempts" }` (맞는 코드도). 10분이 지나면 다시 받는다.
 * - 서버에 AI_LOCK_CODE가 없거나 비어 있으면 200 `{ ok: false, reason: "not_configured" }` (B2-16 8번. 틀린 시도로 세지 않는다).
 * - 앞뒤 공백은 떼고 비교하고, 대소문자는 구분한다 (domain/ai-lock.ts).
 * 코드는 로그에 남기지 않는다 (runApi는 본문을 남기지 않는다).
 */

import { unlockAi } from "../../../../data/ai-lock.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runApi(request, async () => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const result = await unlockAi({ code: body.body.code });
    if (!result.ok && result.reason === "too_many_attempts") {
      return rejectAtApiLayer("too_many_attempts");
    }
    return apiJson(result);
  });
}
