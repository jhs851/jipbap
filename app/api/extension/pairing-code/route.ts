/**
 * `POST /api/extension/pairing-code`: 쿠팡 확장 연결 코드 받기 (v3 B3-18, docs/api-v3.md 3.2·10.2, docs/v3-auth-design.md 1.6).
 *
 * 본문 `{ client?: "pc" | "safari" }` (묶음 라 B3-49). 없으면 pc(옛 앱 빌드 7은 `{}`를 보낸다). 그 밖의 값은 400 invalid_input.
 * - pc: 승인된 사용자이고 자동 담기가 켜졌을 때만(281행). 꺼졌으면 403 auto_cart_disabled.
 * - safari: 승인된 사용자 누구나(자동 담기 꺼짐 포함). 앱이 받아 곧바로 `POST /api/extension/token`으로 바꾼다(380행 Q1 A).
 * 성공은 `{ ok: true, code, expiresAt }`. code는 8자리 숫자이고 10분 동안 한 번만 쓸 수 있다. 같은 client의 앞 코드는 끝난다.
 */
import { createPairingCode } from "../../../../data/extension-tokens.ts";
import { getMe } from "../../../../data/me.ts";
import type { PairingCodeSuccess } from "../../../../domain/api-responses.ts";
import { extensionClientOf } from "../../../../domain/extension-client.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const client = extensionClientOf(body.body.client);
    if (client === null) return rejectAtApiLayer("invalid_input");
    if (client === "pc") {
      const me = await getMe(userId);
      if (me?.autoCartEnabled !== true) {
        return rejectAtApiLayer("auto_cart_disabled");
      }
    }
    const { code, expiresAt } = await createPairingCode(userId, client);
    const result: PairingCodeSuccess = {
      ok: true,
      code,
      expiresAt: expiresAt.toISOString(),
    };
    return apiJson(result);
  });
}
