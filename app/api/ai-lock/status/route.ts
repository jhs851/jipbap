/**
 * `GET /api/ai-lock/status`: 이 기기의 AI 잠금이 풀려 있는가 (B2-16, docs/api-v2.md 9.1).
 *
 * `Authorization: Bearer <unlockKey>`를 보내면 지금 서버의 코드와 맞는지 `{ ok: true, unlocked }`로 돌려준다.
 * 머리글이 없거나 맞지 않으면 unlocked: false다 (거절이 아니다). 코드가 바뀌면 옛 값은 false가 된다 (v2 Q26).
 * DB를 읽지 않는다. 요청 머리글을 읽으므로 요청마다 돈다 (6장).
 */

import { isUnlockedRequest } from "../../../../data/ai-lock-key.ts";
import type { AiLockStatus } from "../../../../domain/ai-lock.ts";
import { apiJson } from "../../_shared/api-json.ts";
import { runApi } from "../../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runApi(request, async () => {
    const body: AiLockStatus = {
      ok: true,
      unlocked: isUnlockedRequest(
        request.headers.get("authorization"),
        process.env,
      ),
    };
    return apiJson(body);
  });
}
