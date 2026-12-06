/**
 * `GET /api/conversations/{conversationId}`: 한 대화 읽기, `DELETE …`: 한 대화 지우기 (v3 B3-37, docs/api-v3.md 8.5).
 *
 * - 번호는 양의 정수만 받는다. 모양이 틀리면 400 invalid_input (api-v2 2.3).
 * - 없는 번호와 남의 번호는 같다: 읽기는 200 not_found, 지우기는 아무것도 지우지 않고 `{ ok: true }` (api-v3 4.1).
 * - AI 검사를 거치지 않는다 (AI가 꺼진 사람도 보고 지운다). 대화 글을 로그에 남기지 않는다.
 * 캐시: 세션 쿠키를 읽으므로 요청마다 돈다.
 */
import {
  deleteConversation,
  readConversation,
} from "../../../../data/conversations.ts";
import type {
  ConversationResponse,
  DeleteConversationsResponse,
} from "../../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readPathId } from "../../_shared/path-id.ts";
import { runApi } from "../../_shared/run-api.ts";

type Context = RouteContext<"/api/conversations/[conversationId]">;

export function GET(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const id = readPathId((await ctx.params).conversationId);
    if (id === null) return rejectAtApiLayer("invalid_input");
    const body: ConversationResponse = await readConversation(userId, id);
    return apiJson(body);
  });
}

export function DELETE(request: Request, ctx: Context): Promise<Response> {
  return runApi(request, async (userId) => {
    const id = readPathId((await ctx.params).conversationId);
    if (id === null) return rejectAtApiLayer("invalid_input");
    const body: DeleteConversationsResponse = await deleteConversation(
      userId,
      id,
    );
    return apiJson(body);
  });
}
