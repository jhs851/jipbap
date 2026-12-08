/**
 * 쿠팡 확장 토큰 (v3 B3-18, docs/api-v3.md 3.2, docs/v3-auth-design.md 1.6·5장).
 *
 * - `POST`: 세션 없이 연다(연결 코드가 증명). 본문 `{ code, client?: "pc" | "safari" }` → `{ ok: true, token, expiresAt }`.
 *   client가 없으면 pc(옛 PC 확장, 묶음 라 B3-49, 10.2). 그 밖의 값은 400 invalid_input.
 *   코드가 없음·끝남·이미 씀이거나, 코드를 받은 client와 보낸 client가 다르면 400 pairing_code_invalid. 같은 IP에서 10분에 10번을 넘으면 429 too_many_attempts와 Retry-After(초).
 *   맞든 틀리든 모든 시도를 센다. IP는 x-forwarded-for(Vercel이 덮어씀, 로그인 한도와 같다).
 * - `DELETE`: 확장 로그아웃. `Authorization: Bearer <토큰>`의 그 토큰을 지운다 → `{ ok: true }`. 토큰이 없음·끝남이면 401 unauthenticated.
 * 코드·토큰은 로그에 남기지 않는다.
 */
import { bearerTokenOf } from "../../../../data/access.ts";
import {
  exchangePairingCode,
  revokeExtensionToken,
  takeExtensionTokenAttempt,
} from "../../../../data/extension-tokens.ts";
import type { ExtensionTokenSuccess } from "../../../../domain/api-responses.ts";
import { extensionClientOf } from "../../../../domain/extension-client.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runPublicApi } from "../../_shared/run-api.ts";

function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
  );
}

export function POST(request: Request): Promise<Response> {
  return runPublicApi(request, async () => {
    const attempt = await takeExtensionTokenAttempt(clientIp(request));
    if (!attempt.ok) {
      const response = rejectAtApiLayer("too_many_attempts");
      response.headers.set("Retry-After", String(attempt.retryAfterSeconds));
      return response;
    }
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const client = extensionClientOf(body.body.client);
    if (client === null) return rejectAtApiLayer("invalid_input");
    const result = await exchangePairingCode(body.body.code, client);
    if (!result.ok) return rejectAtApiLayer("pairing_code_invalid");
    const success: ExtensionTokenSuccess = {
      ok: true,
      token: result.token,
      expiresAt: result.expiresAt.toISOString(),
    };
    return apiJson(success);
  });
}

export function DELETE(request: Request): Promise<Response> {
  return runPublicApi(request, async () => {
    const token = bearerTokenOf(request.headers);
    if (token === null || !(await revokeExtensionToken(token))) {
      return rejectAtApiLayer("unauthenticated");
    }
    return apiJson({ ok: true });
  });
}
