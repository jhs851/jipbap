/**
 * `POST /api/me/application`: 신청서 내기 (v3 B3-03 1·2번, docs/api-v3.md 3.2).
 *
 * Apple·Google로 처음 들어온 사람(신청서 전)이 이름, 만 14세 이상 확인, 가입 동의 문구 버전을 보낸다.
 * - 성공하면 승인 대기가 된다: 200 `{ ok: true, status: "pending" }`.
 * - 항목 오류는 400 `application_invalid`와 칸마다의 errors (이메일 신청의 오류와 같은 400).
 * - 이미 낸 사람(대기·승인)은 200 `already_applied`이고 아무것도 바꾸지 않는다.
 * - 임시 비밀번호로 들어와 아직 바꾸지 않았으면 403 `password_change_required` (B3-19, 설계 1.7의 2번: 내 상태만 예외).
 */
import { submitApplication } from "../../../../data/me.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runSessionApi } from "../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runSessionApi(request, async ({ userId, mustChangePassword }) => {
    if (mustChangePassword) return rejectAtApiLayer("password_change_required");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const { name, age14, termsVersion } = body.body;
    const result = await submitApplication(userId, {
      name,
      age14,
      termsVersion,
    });
    return apiJson(
      result,
      !result.ok && result.reason === "application_invalid" ? 400 : 200,
    );
  });
}
