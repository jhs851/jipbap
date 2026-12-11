/**
 * `POST /api/assistant/proposals`: T1 문장 → 할 일 목록 (B2-19, docs/api-v2.md 10.7), 되묻기로 대화 시작 (v3 B3-38, api-v3 8.5).
 *
 * - AI를 부르므로 runAiApi로 감싼다. AI가 꺼진 사용자는 403 ai_disabled, 동의 전이면 403 ai_consent_required이고 AI 서비스에 닿지 않는다 (B3-13).
 * - 본문 `{ text, viewedWeek, selectedDay, features? }` (app/api/_shared/assistant-input.ts). 모양이 틀리면 400 invalid_input이고 AI를 부르지 않는다.
 * - 결과는 저장하지 않은 할 일 목록이다 (200). AI 쪽 실패는 200 ai_failed, 4번 안에 못 끝내면 200 too_many_steps.
 * - features에 "conversation"이 있으면 되묻기 도구를 주고, AI가 되물으면 대화를 만들어 `{ ok: true, clarification, conversation }` (B3-38).
 *   없으면(옛 TestFlight 빌드) 지금과 글자 하나 다르지 않다 (api-v3 8.7). 선택 머리글 Idempotency-Key는 되묻기가 나온 때만 기억한다.
 * - 오늘은 getTodayForApi로 구한다 (앱 테스트의 X-E2E-Today를 따른다, 7.2).
 * - E2E 서버에서 E2E_AI_SCRIPT를 주면 실제 Claude 대신 대본으로 답한다 (data/ai/e2e-ai-script.ts, 운영·개발에서는 켜지지 않는다).
 */

import { askClaudeAssistant } from "../../../../data/ai/assistant-model.ts";
import { e2eAiModels } from "../../../../data/ai/e2e-ai-script.ts";
import { proposeFirstSentence } from "../../../../data/assistant/conversation-turn.ts";
import { getTodayForApi } from "../../../../data/today.ts";
import {
  IDEMPOTENCY_KEY_HEADER,
  readIdempotencyKey,
} from "../../../../domain/idempotency-key.ts";
import { runAiApi } from "../../_shared/ai-guard.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readAssistantInput } from "../../_shared/assistant-input.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";

export function POST(request: Request): Promise<Response> {
  // 말로 시키기 기록의 걸린 시간은 요청을 받은 때부터 (api-v3 19.1)
  const startedAt = Date.now();
  return runAiApi(request, async (userId) => {
    const key = readIdempotencyKey(request.headers.get(IDEMPOTENCY_KEY_HEADER));
    if (key === "invalid") return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const input = readAssistantInput(body.body);
    if (input === null) return rejectAtApiLayer("invalid_input");
    const today = await getTodayForApi(request);
    const models = e2eAiModels() ?? { askModel: askClaudeAssistant };
    return apiJson(
      await proposeFirstSentence(input, {
        userId,
        today,
        idempotencyKey: key,
        startedAt,
        ...models,
      }),
    );
  });
}
