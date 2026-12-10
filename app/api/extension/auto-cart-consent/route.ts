/**
 * `POST /api/extension/auto-cart-consent`: 쿠팡 위험 안내 동의 (묶음 라 B3-50, docs/api-v3.md 10.4).
 *
 * 앱(세션 쿠키)이 부른다(F3-49). 주소의 extension은 Safari 확장이 확장 토큰으로 부르던 때(B3-50)의 이름이다 —
 * 확장 토큰은 라-4(B3-53)로 없어져 세션 쿠키만 받는다. 앱이 이 주소를 쓰므로 주소는 그대로 둔다(팀 기본값 19).
 * - 본문 `{ version }`: 앱이 보여 준 위험 안내 문구 버전 → `{ ok: true }`.
 * - 자동 담기가 꺼졌으면 403 auto_cart_disabled, 받는 버전(domain/auto-cart-consent-versions.ts)이 아니면 400 invalid_input이고 남기지 않는다.
 *   첫 버전 전에는 받는 목록이 비어 있어 켜진 사람도 늘 invalid_input이다.
 * - 같은 버전의 유효한 동의가 있으면 줄을 더하지 않고 ok. 동의는 사람마다 남아 다른 아이폰에서도 다시 묻지 않는다.
 * - 동의 뒤 다음 장보기 읽기부터 autoCart가 on이다. 이 응답에는 장보기를 싣지 않는다.
 * 거두는 주소는 없다(10.4).
 */
import { agreeToAutoCartConsent } from "../../../../data/auto-cart.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runApi } from "../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const result = await agreeToAutoCartConsent(userId, body.body.version);
    if (!result.ok) return rejectAtApiLayer(result.reason);
    return apiJson(result);
  });
}
