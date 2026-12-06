/**
 * `GET /api/conversations`: 대화 기록 목록, `DELETE /api/conversations`: 대화 기록 모두 지우기 (v3 B3-37, docs/api-v3.md 8.5).
 *
 * - AI 검사(runAiApi)를 거치지 않는다: AI가 꺼진 사람·동의를 거둔 사람도 기록을 보고 지운다 (B3-37 5번, 묶음 나 팀 기본값 7).
 *   AI 서비스는 부르지 않는다.
 * - 목록은 그 사람의 대화만, 마지막으로 주고받은 때가 늦은 것부터다. 지우기는 지울 것이 없어도 `{ ok: true }`다.
 * - 대화 글을 로그에 남기지 않는다 (B3-37 7번). runApi는 메서드·경로만 남긴다.
 * 캐시: 세션 쿠키를 읽으므로 요청마다 돈다.
 */
import {
  deleteAllConversations,
  listConversations,
} from "../../../data/conversations.ts";
import type {
  ConversationListResponse,
  DeleteConversationsResponse,
} from "../../../domain/api-responses.ts";
import { apiJson } from "../_shared/api-json.ts";
import { runApi } from "../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body: ConversationListResponse = {
      ok: true,
      view: await listConversations(userId),
    };
    return apiJson(body);
  });
}

export function DELETE(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body: DeleteConversationsResponse =
      await deleteAllConversations(userId);
    return apiJson(body);
  });
}
