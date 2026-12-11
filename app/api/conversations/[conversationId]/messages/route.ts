/**
 * `POST /api/conversations/{conversationId}/messages`: 되묻기에 이어 말하기 (v3 B3-38, docs/api-v3.md 8.4·8.5·8.6).
 *
 * - AI를 부르므로 runAiApi로 감싼다. 대화 중 AI가 꺼지거나 동의를 거두면 403 ai_disabled·ai_consent_required이고 AI는 불리지 않는다.
 *   그때까지의 대화 기록은 그대로다 (B3-38 9번).
 * - 본문은 첫 문장과 같은 `{ text, viewedWeek, selectedDay, features }`, 선택 머리글 Idempotency-Key(말 하나마다 키 하나).
 *   번호·본문·키 모양이 틀리면 400 invalid_input.
 * - 결과 200: `{ ok: true, proposal | clarification | recipeDraft, conversation }`. 거절 200: not_found(없는·남의 번호), conversation_ended,
 *   conversation_turn_limit, turn_in_progress (모두 AI를 부르지 않음). AI 실패 200 ai_failed·too_many_steps(턴으로 세지 않음).
 * - 대화 글은 로그에 남기지 않는다 (B3-37 7번).
 */
import { askClaudeAssistant } from "../../../../../data/ai/assistant-model.ts";
import { e2eAiModels } from "../../../../../data/ai/e2e-ai-script.ts";
import { continueConversation } from "../../../../../data/assistant/conversation-turn.ts";
import { getTodayForApi } from "../../../../../data/today.ts";
import type { ConversationMessageResponse } from "../../../../../domain/api-responses.ts";
import {
  IDEMPOTENCY_KEY_HEADER,
  readIdempotencyKey,
} from "../../../../../domain/idempotency-key.ts";
import { runAiApi } from "../../../_shared/ai-guard.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { readAssistantInput } from "../../../_shared/assistant-input.ts";
import { readJsonObjectBody } from "../../../_shared/json-body.ts";
import { readPathId } from "../../../_shared/path-id.ts";

type Context = RouteContext<"/api/conversations/[conversationId]/messages">;

export function POST(request: Request, ctx: Context): Promise<Response> {
  // 말로 시키기 기록의 걸린 시간은 요청을 받은 때부터 (api-v3 19.1)
  const startedAt = Date.now();
  return runAiApi(request, async (userId) => {
    const id = readPathId((await ctx.params).conversationId);
    if (id === null) return rejectAtApiLayer("invalid_input");
    const key = readIdempotencyKey(request.headers.get(IDEMPOTENCY_KEY_HEADER));
    if (key === "invalid") return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const input = readAssistantInput(body.body);
    if (input === null) return rejectAtApiLayer("invalid_input");
    const today = await getTodayForApi(request);
    const models = e2eAiModels() ?? { askModel: askClaudeAssistant };
    const result: ConversationMessageResponse = await continueConversation(
      id,
      input,
      { userId, today, idempotencyKey: key, startedAt, ...models },
    );
    return apiJson(result);
  });
}
