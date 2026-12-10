/**
 * 사용자 관리 API (docs/api-v3.md 3.2). 응답은 requestApi가 api-v2 2.2대로 나눈다.
 * 관리자 주소의 거절: 200 not_found(없는 사람·그 동작의 대상이 아님), 403 not_admin, 400 no_password_login.
 */

import type { Applicant, ApprovedUser } from "../../../domain/api-responses.ts";
import { requestApi } from "../api/request-api";

type NotFound = { ok: false; reason: "not_found" };
type NotAdmin = { ok: false; reason: "not_admin" };

export function readApplicants() {
  return requestApi<{ ok: true; view: Applicant[] }, NotAdmin>(
    "/api/admin/applicants",
    { rejectionReasons: ["not_admin"] },
  );
}

export function readApprovedUsers() {
  return requestApi<{ ok: true; view: ApprovedUser[] }, NotAdmin>(
    "/api/admin/users",
    { rejectionReasons: ["not_admin"] },
  );
}

export function decideApplicant(
  userId: string,
  decision: "approve" | "reject",
) {
  return requestApi<{ ok: true }, NotFound | NotAdmin>(
    `/api/admin/applicants/${encodeURIComponent(userId)}/${decision}`,
    { method: "POST", rejectionReasons: ["not_found", "not_admin"] },
  );
}

/** AI·쿠팡 자동 담기 스위치 (design-v3 32.4, F3-42 1번). 보낸 칸만 바뀐다 (`PUT …/features`) */
export function setUserFeature(
  userId: string,
  feature: { aiEnabled: boolean } | { autoCartEnabled: boolean },
) {
  return requestApi<{ ok: true }, NotFound | NotAdmin>(
    `/api/admin/users/${encodeURIComponent(userId)}/features`,
    {
      method: "PUT",
      body: feature,
      rejectionReasons: ["not_found", "not_admin"],
    },
  );
}

export function issueTemporaryPassword(userId: string) {
  return requestApi<
    { ok: true; temporaryPassword: string },
    NotFound | NotAdmin | { ok: false; reason: "no_password_login" }
  >(`/api/admin/users/${encodeURIComponent(userId)}/temporary-password`, {
    method: "POST",
    rejectionReasons: ["not_found", "not_admin", "no_password_login"],
  });
}
