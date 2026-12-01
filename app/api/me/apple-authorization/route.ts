/**
 * `POST /api/me/apple-authorization`: Apple 토큰 취소 준비 (v3 B3-20, docs/api-v3.md 3.2, docs/ops-setup-social-login.md 6장).
 *
 * 본문 `{ code }`: 앱이 Apple 로그인 직후 받은 authorization code(5분, 한 번만). 세션만 본다(신청서 전·대기도 부른다:
 * 신청 취소도 토큰 취소 대상이다). 서버가 refresh token으로 바꿔 저장하고, 계정을 지울 때 그 값으로 Apple 토큰을 취소한다.
 * → 200 `{ ok: true, stored }`. 키가 없거나 교환이 실패해도 200 `stored: false`(로그인을 막지 않음).
 * code가 1~2048자 글자가 아니면 400 invalid_input. 코드·토큰은 기록에 남기지 않는다.
 */
import { saveAppleAuthorization } from "../../../../data/apple-authorization.ts";
import type { AppleAuthorizationSuccess } from "../../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runSessionApi } from "../../_shared/run-api.ts";

const CODE_MAX = 2048;

export function POST(request: Request): Promise<Response> {
  return runSessionApi(request, async ({ userId, mustChangePassword }) => {
    // 임시 비밀번호 상태는 내 상태 말고 모두 막는다 (B3-19, 설계 1.7의 2번)
    if (mustChangePassword) return rejectAtApiLayer("password_change_required");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const code = body.body.code;
    if (typeof code !== "string" || code === "" || code.length > CODE_MAX) {
      return rejectAtApiLayer("invalid_input");
    }
    const result: AppleAuthorizationSuccess = await saveAppleAuthorization(
      userId,
      code,
    );
    return apiJson(result);
  });
}
