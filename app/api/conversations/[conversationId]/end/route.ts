/**
 * `POST /api/conversations/{conversationId}/end`: 시트를 닫아 대화를 그만둔다 (v3 B3-38, docs/api-v3.md 8.5).
 *
 * - AI 검사를 거치지 않는다(AI를 부르지 않는다. 대화 중 AI가 꺼진 사람도 그만둘 수 있다). 세션 + 승인됨만 본다.
 * - 이미 끝났거나 없는·남의 번호여도 `{ ok: true }`이고 남의 대화는 그대로다. 번호 모양이 틀리면 400 invalid_input.
 * - 본문은 읽지 않는다(`{}`를 보내도 된다).
 */
import { endConversation } from "../../../../../data/conversations.ts";
import type { EndConversationResponse } from "../../../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { readPathId } from "../../../_shared/path-id.ts";
import { runApi } from "../../../_shared/run-api.ts";

type Context = RouteContext<"/api/conversations/[conversationId]/end">;

export function POST(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const id = readPathId((await ctx.params).conversationId);
    if (id === null) return rejectAtApiLayer("invalid_input");
    const body: EndConversationResponse = await endConversation(userId, id);
    return apiJson(body);
  });
}
