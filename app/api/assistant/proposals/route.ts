/**
 * `POST /api/assistant/proposals`: T1 문장 → 할 일 목록 (B2-19, docs/api-v2.md 10.7).
 *
 * - AI를 부르므로 runAiApi로 감싼다. AI가 꺼진 사용자는 403 ai_disabled, 동의 전이면 403 ai_consent_required이고 AI 서비스에 닿지 않는다 (B3-13).
 * - 본문 `{ text, viewedWeek, selectedDay }`. text는 앞뒤 공백을 뗀 뒤 1~4,000자(레시피 글도 이 주소로 받는다, 10.8), viewedWeek는 월요일 날짜, selectedDay는
 *   날짜나 null. 모양이 틀리면 400 invalid_input이고 AI를 부르지 않는다.
 * - 결과는 저장하지 않은 할 일 목록이다 (200). AI 쪽 실패는 200 ai_failed, 4번 안에 못 끝내면 200 too_many_steps.
 * - 오늘은 getTodayForApi로 구한다 (앱 테스트의 X-E2E-Today를 따른다, 7.2).
 * - E2E 서버에서 E2E_AI_SCRIPT를 주면 실제 Claude 대신 대본으로 답한다 (data/ai/e2e-ai-script.ts, 운영·개발에서는 켜지지 않는다).
 */

import { askClaudeAssistant } from "../../../../data/ai/assistant-model.ts";
import { e2eAiModels } from "../../../../data/ai/e2e-ai-script.ts";
import {
  ASSISTANT_TEXT_MAX_LENGTH,
  createAssistantProposal,
} from "../../../../data/assistant/proposal.ts";
import { getTodayForApi } from "../../../../data/today.ts";
import { isDateString, isWeekStart } from "../../../../domain/date.ts";
import { runAiApi } from "../../_shared/ai-guard.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";

function readInput(body: Record<string, unknown>) {
  const { text, viewedWeek, selectedDay } = body;
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (trimmed === "" || [...trimmed].length > ASSISTANT_TEXT_MAX_LENGTH) {
    return null;
  }
  if (!isWeekStart(viewedWeek)) return null;
  if (selectedDay !== null && !isDateString(selectedDay)) return null;
  // 앱이 그릴 줄 아는 기능 (B3-33, 선택). 글자 배열이 아니면 없는 것으로 본다
  const features = Array.isArray(body.features)
    ? body.features.filter((item): item is string => typeof item === "string")
    : [];
  return { text: trimmed, viewedWeek, selectedDay, features };
}

export function POST(request: Request): Promise<Response> {
  return runAiApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const input = readInput(body.body);
    if (input === null) return rejectAtApiLayer("invalid_input");
    const today = await getTodayForApi(request);
    const models = e2eAiModels() ?? { askModel: askClaudeAssistant };
    return apiJson(
      await createAssistantProposal(input, { userId, today, ...models }),
    );
  });
}
