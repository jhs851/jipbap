/**
 * 몸무게 기록 넣기·고치기·지우기 (docs/api-v3.md 8.5, design-v3 49.3). 읽기는 body-profile-requests.ts의 useWeightRecords.
 * - `PUT /api/weight-records/{date}` `{ weightKg, skeletalMuscleKg? }`: 그날 줄 전체를 직접으로 쓴다. ① 없음·다시 동의 전이면 403
 * - `DELETE /api/weight-records/{date}`: ①을 보지 않는다 (다시 동의 전이어도 지울 수 있다)
 */
import type {
  BodyFieldError,
  WeightRecordField,
} from "../../../domain/body-profile-input.ts";
import { requestApi } from "../api/request-api";

export type SaveWeightRecordOutcome =
  | { kind: "saved" }
  | { kind: "invalid"; errors: BodyFieldError<WeightRecordField>[] }
  | { kind: "consent_required" }
  | { kind: "failed" };

export async function saveWeightRecord(
  date: string,
  body: Record<string, unknown>,
): Promise<SaveWeightRecordOutcome> {
  const result = await requestApi<
    { ok: true },
    | {
        ok: false;
        reason: "invalid_input";
        errors?: BodyFieldError<WeightRecordField>[];
      }
    | { ok: false; reason: "body_consent_required" }
  >(`/api/weight-records/${date}`, {
    method: "PUT",
    body,
    rejectionReasons: ["invalid_input", "body_consent_required"],
  });
  if (result.kind === "success") return { kind: "saved" };
  if (result.kind === "unexpected") return { kind: "failed" };
  if (result.body.reason === "body_consent_required") {
    return { kind: "consent_required" };
  }
  // 400 invalid_input(날짜 모양·본문 모양)은 errors가 없다: 칸 문구를 낼 수 없으니 실패와 같게
  return Array.isArray(result.body.errors)
    ? { kind: "invalid", errors: result.body.errors }
    : { kind: "failed" };
}

export async function deleteWeightRecord(date: string): Promise<boolean> {
  const result = await requestApi<{ ok: true }, never>(
    `/api/weight-records/${date}`,
    { method: "DELETE" },
  );
  return result.kind === "success";
}
