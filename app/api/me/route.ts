/**
 * `GET /api/me`: 내 상태 (v3 B3-03 5번, docs/api-v3.md 3.2).
 *
 * 세션만 있으면 상태(신청서 전·대기·승인)와 상관없이 온다. 앱은 이 값으로 신청서·승인 대기·본 화면 중 무엇을 보일지 정한다.
 * 거절된 사람은 계정이 없으므로 세션도 없어 401 unauthenticated다.
 */
import { getMe } from "../../../data/me.ts";
import type { MeSuccess } from "../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../_shared/api-json.ts";
import { runSessionApi } from "../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runSessionApi(request, async ({ userId }) => {
    const me = await getMe(userId);
    if (me === null) return rejectAtApiLayer("unauthenticated");
    const body: MeSuccess = { ok: true, me };
    return apiJson(body);
  });
}
