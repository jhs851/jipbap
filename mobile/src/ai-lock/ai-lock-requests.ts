/**
 * AI 잠금 API (docs/api-v2.md 9장). 응답은 requestApi가 api-v2 2.2대로 거절·예상 못 한 오류로 나눈다.
 */
import type {
  AiLockStatusResponse,
  UnlockAiResponse,
} from "../../../domain/api-responses.ts";
import { requestApi } from "../api/request-api";
import { timeout } from "../theme/tokens";

type UnlockSuccess = Extract<UnlockAiResponse, { ok: true }>;
type UnlockRejection = {
  ok: false;
  reason: "wrong_code" | "too_many_attempts" | "not_configured";
};

/**
 * 잠금 풀기 `POST /api/ai-lock/unlock`. 넣은 글을 그대로 보낸다: 앞뒤 공백은 서버가 떼고 비교한다 (api-v2 9장 B2-16 8번).
 * 쓰기 요청이라 20초 한도다 (1.17).
 */
export function unlockAi(code: string) {
  return requestApi<UnlockSuccess, UnlockRejection>("/api/ai-lock/unlock", {
    method: "POST",
    body: { code },
    rejectionReasons: ["wrong_code", "too_many_attempts", "not_configured"],
    timeoutMs: timeout.write,
  });
}

/** 잠금 상태 `GET /api/ai-lock/status`. 이 아이폰의 풀기 값이 지금 코드와 맞는가. 읽기라 15초 한도다. */
export function readAiLockStatus(unlockKey: string) {
  return requestApi<Extract<AiLockStatusResponse, { ok: true }>>(
    "/api/ai-lock/status",
    { bearer: unlockKey, timeoutMs: timeout.read },
  );
}
