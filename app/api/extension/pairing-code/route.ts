/**
 * `POST /api/extension/pairing-code`: 쿠팡 확장 연결 코드 받기 (v3 B3-18, docs/api-v3.md 3.2, docs/v3-auth-design.md 1.6).
 *
 * 본문은 `{}`다. 승인된 사용자이고 자동 담기가 켜졌을 때만(묶음 라 전까지 심바만, 265행 ④) `{ ok: true, code, expiresAt }`.
 * code는 8자리 숫자이고 10분 동안 한 번만 쓸 수 있다. 새로 받으면 앞 코드는 끝난다. 자동 담기가 꺼졌으면 403 auto_cart_disabled.
 */
import { createPairingCode } from "../../../../data/extension-tokens.ts";
import { getMe } from "../../../../data/me.ts";
import type { PairingCodeSuccess } from "../../../../domain/api-responses.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const me = await getMe(userId);
    if (me?.autoCartEnabled !== true) {
      return rejectAtApiLayer("auto_cart_disabled");
    }
    const { code, expiresAt } = await createPairingCode(userId);
    const result: PairingCodeSuccess = {
      ok: true,
      code,
      expiresAt: expiresAt.toISOString(),
    };
    return apiJson(result);
  });
}
