/**
 * `POST /api/assistant/proposals/apply`: T1 할 일 목록 적용 (B2-21, docs/api-v2.md 10.9).
 *
 * - AI를 부르지 않지만 대화 입력의 일부라 runAiApi로 AI 켜짐·동의를 검사한다 (B3-13 6번). 심바가 AI를 끈 뒤의 적용은 403 ai_disabled.
 * - 본문 `{ lines: [{ action, basis }] }`. 확인 화면이 남긴 줄을 목록 순서 그대로, 1~30줄. 모양이 틀리면 400 invalid_input.
 * - 결과 200: `{ ok: true, applied }` 또는 `{ ok: false, reason: "rejected", rejected: [{ index, reason }] }` (아무것도 저장 안 함).
 * - 오늘은 getTodayForApi로 구한다 (7.2).
 */

import {
  applyAssistantActions,
  readApplyLines,
} from "../../../../../data/assistant/apply.ts";
import { getTodayForApi } from "../../../../../data/today.ts";
import { runAiApi } from "../../../_shared/ai-guard.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../_shared/json-body.ts";

export function POST(request: Request): Promise<Response> {
  return runAiApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const lines = readApplyLines(body.body.lines);
    if (lines === null) return rejectAtApiLayer("invalid_input");
    const today = await getTodayForApi(request);
    return apiJson(await applyAssistantActions(lines, { today, userId }));
  });
}
