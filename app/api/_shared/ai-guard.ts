/**
 * AI를 부르는 앱용 API의 잠금 검사 (B2-16 2·3·4번, docs/api-v2.md 9.1).
 *
 * T1 대화 입력 등 AI 서비스를 부르는 Route Handler(B2-17 이후)는 runApi 대신 runAiApi로 감싼다.
 * `Authorization: Bearer <unlockKey>`가 지금 서버의 코드로 만든 값과 맞지 않으면 403 ai_locked를 돌려주고
 * work를 부르지 않는다. 그래서 잠금을 풀지 않은 요청은 AI 서비스에 닿지 않는다 (2번).
 * 식단·장보기·레시피·설정·평가 API는 이 검사를 거치지 않는다 (6번).
 */
import type { ApiAccess } from "../../../data/access.ts";
import { isUnlockedRequest } from "../../../data/ai-lock-key.ts";
import { rejectAtApiLayer } from "./api-json.ts";
import { runApi } from "./run-api.ts";

export function runAiApi(
  request: Request,
  work: (access: ApiAccess) => Promise<Response>,
): Promise<Response> {
  return runApi(request, async (access) => {
    if (!isUnlockedRequest(request.headers.get("authorization"), process.env)) {
      return rejectAtApiLayer("ai_locked");
    }
    return work(access);
  });
}
