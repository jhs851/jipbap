/**
 * `POST /api/admin/applicants/{userId}/approve`: 신청자 승인 (v3 B3-12 3~5번, docs/api-v3.md 3.2).
 *
 * 본문은 `{}`다. 기본 레시피·재료·설정 복사와 상태 변경이 한 트랜잭션이다(data/admin.ts의 approveApplicant).
 * 이미 승인됐으면 아무것도 하지 않고 ok, 없는 id·신청서 전은 200 not_found다.
 */
import { approveApplicant } from "../../../../../../data/admin.ts";
import { apiJson, rejectAtApiLayer } from "../../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../../_shared/json-body.ts";
import { readPathUserId } from "../../../../_shared/path-id.ts";
import { runAdminApi } from "../../../../_shared/run-api.ts";

export function POST(
  request: Request,
  ctx: RouteContext<"/api/admin/applicants/[userId]/approve">,
): Promise<Response> {
  return runAdminApi(request, async () => {
    const userId = readPathUserId((await ctx.params).userId);
    if (userId === null) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    return apiJson(await approveApplicant(userId));
  });
}
