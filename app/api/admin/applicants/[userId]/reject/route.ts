/**
 * `POST /api/admin/applicants/{userId}/reject`: 신청자 거절 (v3 B3-12 6번, docs/api-v3.md 3.2).
 *
 * 본문은 `{}`다. 신청자(승인 대기)만 받고 그 계정을 바로 지운다(같은 수단으로 다시 신청할 수 있다).
 * 승인된 사람·신청서 전·없는 id는 200 not_found다. 승인된 사람을 지우는 길은 없다 (B3-12 8번).
 */
import { rejectApplicant } from "../../../../../../data/admin.ts";
import { apiJson, rejectAtApiLayer } from "../../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../../_shared/json-body.ts";
import { readPathUserId } from "../../../../_shared/path-id.ts";
import { runAdminApi } from "../../../../_shared/run-api.ts";

export function POST(
  request: Request,
  ctx: RouteContext<"/api/admin/applicants/[userId]/reject">,
): Promise<Response> {
  return runAdminApi(request, async () => {
    const userId = readPathUserId((await ctx.params).userId);
    if (userId === null) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    return apiJson(await rejectApplicant(userId));
  });
}
