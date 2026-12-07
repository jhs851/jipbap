/**
 * 대화 기록 API (v3 B3-37, docs/api-v3.md 8.5): 목록·한 대화 읽기와 지우기. AI 검사 없이 세션 + 승인됨이다 —
 * AI가 꺼진 사람·동의를 거둔 사람도 보고 지운다 (design-v3 46.0).
 */
import { useQuery } from "@tanstack/react-query";
import type {
  ConversationListSuccess,
  DeleteConversationsResponse,
} from "../../../domain/api-responses.ts";
import type {
  ConversationListView,
  ConversationReadResult,
} from "../../../domain/conversation.ts";
import { type ApiResult, requestApi } from "../api/request-api";

type Deleted = Extract<DeleteConversationsResponse, { ok: true }>;

/** 목록의 캐시 열쇠. 한 대화 열쇠는 그 뒤에 번호를 붙인다 (지우면 둘 다 무효로) */
export const CONVERSATION_LIST_QUERY_KEY = ["conversations"] as const;

export function conversationQueryKey(id: number) {
  return ["conversations", id] as const;
}

async function fetchConversationList(): Promise<ConversationListView> {
  const result =
    await requestApi<ConversationListSuccess>("/api/conversations");
  if (result.kind !== "success") throw new Error("대화 기록을 불러오지 못했다");
  return result.body.view;
}

/** 대화 기록 목록 (`GET /api/conversations`). 마지막으로 주고받은 때가 늦은 것부터 온다 */
export function useConversationList() {
  return useQuery({
    queryKey: CONVERSATION_LIST_QUERY_KEY,
    queryFn: fetchConversationList,
  });
}

async function fetchConversation(id: number): Promise<ConversationReadResult> {
  const result = await requestApi<
    Extract<ConversationReadResult, { ok: true }>,
    Extract<ConversationReadResult, { ok: false }>
  >(`/api/conversations/${id}`, { rejectionReasons: ["not_found"] });
  if (result.kind === "unexpected") throw new Error("대화를 불러오지 못했다");
  return result.body;
}

/** 한 대화 (`GET /api/conversations/{id}`). 다른 기기에서 지웠거나 90일이 지났으면 not_found */
export function useConversation(id: number) {
  return useQuery({
    queryKey: conversationQueryKey(id),
    queryFn: () => fetchConversation(id),
  });
}

/** 한 대화 지우기. 지울 것이 없어도 성공이다 */
export function deleteConversation(
  id: number,
): Promise<ApiResult<Deleted, never>> {
  return requestApi(`/api/conversations/${id}`, { method: "DELETE" });
}

/** 모두 지우기 */
export function deleteAllConversations(): Promise<ApiResult<Deleted, never>> {
  return requestApi("/api/conversations", { method: "DELETE" });
}
