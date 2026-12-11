/**
 * `POST /api/ingredients/nutrition-photo` 본문 `{ unit, photo: { mediaType, base64 } }`: 포장지 영양성분표 사진으로
 * 새 재료 영양 네 칸 채우기 (v3 묶음 바 B3-70, docs/api-v3.md 15장, design-v3 60장).
 *
 * - AI를 부르므로 runPhotoAiApi로 감싼다: AI 꺼짐 403 ai_disabled, 동의 없음 403 ai_consent_required,
 *   사진이 든 문구(2026-12-11)의 동의가 없음(옛 버전에만 동의) 403 ai_reconsent_required. 거절이면 본문(사진)을 읽지 않는다.
 * - 본문은 사진 때문에 16 KB가 아니라 PHOTO_BODY_MAX_BYTES(4.3 MB)까지 받는다. 넘으면 413 payload_too_large.
 * - 결과는 200: 읽음(같음·바꿈·못 바꿈), 일부만 읽음, unreadable·photo_unsupported·ai_failed. 아무것도 저장하지 않는다.
 * - E2E 서버에서 E2E_AI_SCRIPT를 주면 실제 Claude 대신 대본의 photoReads로 답한다 (data/ai/e2e-ai-script.ts).
 */
import { e2eAiModels } from "../../../../data/ai/e2e-ai-script.ts";
import { askClaudePhotoNutritionFor } from "../../../../data/ai/photo-nutrition-model.ts";
import {
  readNutritionPhoto,
  readPhotoNutritionInput,
} from "../../../../data/photo-nutrition.ts";
import { PHOTO_BODY_MAX_BYTES } from "../../../../domain/photo-nutrition.ts";
import { runPhotoAiApi } from "../../_shared/ai-guard.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";

export function POST(request: Request): Promise<Response> {
  return runPhotoAiApi(request, async (userId) => {
    const body = await readJsonObjectBody(request, PHOTO_BODY_MAX_BYTES);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const input = readPhotoNutritionInput(body.body);
    if (input === null) return rejectAtApiLayer("invalid_input");
    const askModel =
      e2eAiModels()?.askPhotoModel ?? askClaudePhotoNutritionFor(userId);
    return apiJson(await readNutritionPhoto(input, askModel));
  });
}
