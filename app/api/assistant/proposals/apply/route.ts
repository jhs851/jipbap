/**
 * `POST /api/assistant/proposals/apply`: T1 할 일 목록 적용 (B2-21, docs/api-v2.md 10.9).
 *
 * - AI를 부르지 않지만 대화 입력의 일부라 runAiApi로 AI 켜짐·동의를 검사한다 (B3-13 6번). 심바가 AI를 끈 뒤의 적용은 403 ai_disabled.
 * - 본문 `{ lines: [{ action, basis }] }`. 확인 화면이 남긴 줄을 목록 순서 그대로, 1~30줄. 모양이 틀리면 400 invalid_input.
 * - 결과 200: `{ ok: true, applied }` 또는 `{ ok: false, reason: "rejected", rejected: [{ index, reason }] }` (아무것도 저장 안 함).
 * - 오늘은 getTodayForApi로 구한다 (7.2).
 * - 선택 칸 conversationId (v3 B3-38, api-v3 8.5): 대화의 마지막 할 일 목록이면 싣는다. 적용 성공 때 그 대화를 applied로 끝내고
 *   적용한 줄을 마지막 턴에 남긴다(같은 트랜잭션). 끝난 대화면 200 conversation_ended, 없는·남의 번호면 200 not_found(적용 안 함).
 *   양의 정수가 아니면 400 invalid_input. 싣지 않거나 null이면 지금과 같다.
 */

import {
  applyAssistantActions,
  readApplyLines,
} from "../../../../../data/assistant/apply.ts";
import { getTodayForApi } from "../../../../../data/today.ts";
import type { ApplyConversationProposalResponse } from "../../../../../domain/api-responses.ts";
import { runAiApi } from "../../../_shared/ai-guard.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../_shared/json-body.ts";

export function POST(request: Request): Promise<Response> {
  return runAiApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const lines = readApplyLines(body.body.lines);
    if (lines === null) return rejectAtApiLayer("invalid_input");
    // null·없음은 대화가 아닌 적용이다
    const conversationId = body.body.conversationId ?? undefined;
    if (
      conversationId !== undefined &&
      !(
        typeof conversationId === "number" &&
        Number.isSafeInteger(conversationId) &&
        conversationId > 0
      )
    ) {
      return rejectAtApiLayer("invalid_input");
    }
    const today = await getTodayForApi(request);
    const result: ApplyConversationProposalResponse =
      await applyAssistantActions(lines, {
        today,
        userId,
        ...(typeof conversationId === "number" ? { conversationId } : {}),
      });
    return apiJson(result);
  });
}
