/**
 * 건강 앱 값 보내기 `POST /api/weight-records/health` (api-v3 8.15, 8.6).
 * ① 없음·다시 동의 전은 403 body_consent_required, 400줄 넘음은 too_many_rows (앱이 400줄씩 나누므로 나오지 않는다, 51.4).
 */
import type { HealthRecordRow } from "../../../domain/health-records-input.ts";
import { requestApi } from "../api/request-api";

export type SendHealthOutcome =
  | { kind: "sent"; saved: number; unchanged: number; skipped: number }
  | { kind: "consent_required" }
  | { kind: "failed" };

export async function sendHealthRows(
  rows: readonly HealthRecordRow[],
): Promise<SendHealthOutcome> {
  const result = await requestApi<
    { ok: true; saved: number; unchanged: number; skipped: number },
    | { ok: false; reason: "body_consent_required" }
    | { ok: false; reason: "too_many_rows" }
  >("/api/weight-records/health", {
    method: "POST",
    body: { rows },
    rejectionReasons: ["body_consent_required", "too_many_rows"],
  });
  if (result.kind === "success") {
    return {
      kind: "sent",
      saved: result.body.saved,
      unchanged: result.body.unchanged,
      skipped: result.body.skipped,
    };
  }
  if (
    result.kind === "rejected" &&
    result.body.reason === "body_consent_required"
  ) {
    return { kind: "consent_required" };
  }
  return { kind: "failed" };
}
