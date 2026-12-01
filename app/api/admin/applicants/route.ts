/**
 * `GET /api/admin/applicants`: 승인 대기 신청자 목록 (v3 B3-12 1번, docs/api-v3.md 3.2).
 *
 * 관리자(심바)만 부른다. 신청 시각 순이고, 신청서 전·승인된 계정은 오지 않는다.
 */
import { listApplicants } from "../../../../data/admin.ts";
import type { ApplicantsSuccess } from "../../../../domain/api-responses.ts";
import { apiJson } from "../../_shared/api-json.ts";
import { runAdminApi } from "../../_shared/run-api.ts";

export function GET(request: Request): Promise<Response> {
  return runAdminApi(request, async () => {
    const body: ApplicantsSuccess = { ok: true, view: await listApplicants() };
    return apiJson(body);
  });
}
