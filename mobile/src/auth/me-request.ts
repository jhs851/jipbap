/**
 * `GET /api/me` (docs/api-v3.md 3.2): 세션만 있으면 상태와 상관없이 내 상태를 준다.
 * 401 `unauthenticated`는 요청 함수가 로그인 모듈에 알린다 (session-link). 여기서는 읽었는지만 본다.
 */
import type { MeSuccess, MeView } from "../../../domain/api-responses.ts";
import { requestApi } from "../api/request-api";

export async function fetchMe(): Promise<MeView | null> {
  const result = await requestApi<MeSuccess>("/api/me");
  return result.kind === "success" ? result.body.me : null;
}
