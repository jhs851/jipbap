/**
 * `POST /api/admin/users/{userId}/temporary-password`: 임시 비밀번호 발급 (v3 B3-19, docs/api-v3.md 3.2, docs/v3-auth-design.md 7장).
 *
 * 본문은 `{}`다. 승인된 사용자의 비밀번호를 12자 임시 비밀번호로 바꾸고 그 값을 이 응답에 한 번만 싣는다.
 * 그 사람의 모든 세션이 끝나고, 다음 로그인은 새 비밀번호를 정하기 전까지 password_change_required다. 24시간 뒤에는 그 값으로 로그인할 수 없다.
 * - 승인된 사용자가 아니면(없음·신청자·신청서 전) 200 not_found.
 * - 비밀번호가 없는 계정(Apple·Google로만 들어옴)이면 400 no_password_login.
 * 로그에 임시 비밀번호를 남기지 않는다 (run-api.ts는 본문·응답을 기록하지 않는다).
 */
import { issueTemporaryPassword } from "../../../../../../data/admin.ts";
import { apiJson, rejectAtApiLayer } from "../../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../../_shared/json-body.ts";
import { readPathUserId } from "../../../../_shared/path-id.ts";
import { runAdminApi } from "../../../../_shared/run-api.ts";

export function POST(
  request: Request,
  ctx: RouteContext<"/api/admin/users/[userId]/temporary-password">,
): Promise<Response> {
  return runAdminApi(request, async () => {
    const userId = readPathUserId((await ctx.params).userId);
    if (userId === null) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const result = await issueTemporaryPassword(userId);
    if (!result.ok && result.reason === "no_password_login") {
      return rejectAtApiLayer("no_password_login");
    }
    return apiJson(result);
  });
}
