/**
 * `POST /api/recipes/disliked-check` 본문 `{ recipeId?, ingredients: RecipeLineInput[] }`: 싫어하는 재료 검사 (v3 B3-28, docs/api-v3.md 7.3).
 *
 * 레시피 폼이 저장 전에 부른다. 아무것도 저장하지 않는다. 막지 않는다: 걸리면 앱이 확인을 보이고 저장은 따로 부른다.
 * AI가 꺼졌거나 동의 전인 사람도 부를 수 있고, 그때는 AI를 부르지 않고 not_checked가 온다 (AI 주소의 ai_disabled 거절이 아니다).
 * 서버에 AI 키가 없으면(E2E 서버 포함) failed다.
 */

import { hasAiKey } from "../../../../data/ai/claude.ts";
import { askClaudeDislikedCheckFor } from "../../../../data/ai/disliked-check.ts";
import { checkRecipeDislikes } from "../../../../data/disliked-check.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    return apiJson(
      await checkRecipeDislikes(
        userId,
        { recipeId: body.body.recipeId, ingredients: body.body.ingredients },
        {
          askModel: hasAiKey() ? askClaudeDislikedCheckFor(userId) : undefined,
        },
      ),
    );
  });
}
