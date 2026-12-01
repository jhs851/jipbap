/**
 * `GET /api/admin/users`: 승인된 사용자 목록 (v3 B3-12 1번, docs/api-v3.md 3.2).
 *
 * 관리자(심바)만 부른다. 승인 시각 순이고 AI·자동 담기 켜짐과 비밀번호 로그인 여부가 온다. 부른 관리자 자신의 줄은 isSelf: true.
 */
import { listApprovedUsers } from "../../../../data/admin.ts";
import type { ApprovedUsersSuccess } from "../../../../domain/api-responses.ts";
import { apiJson } from "../../_shared/api-json.ts";
import { runAdminApi } from "../../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runAdminApi(request, async (adminId) => {
    const body: ApprovedUsersSuccess = {
      ok: true,
      view: await listApprovedUsers(undefined, undefined, adminId),
    };
    return apiJson(body);
  });
}
