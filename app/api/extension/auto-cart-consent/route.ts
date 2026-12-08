/**
 * `POST /api/extension/auto-cart-consent`: 쿠팡 위험 안내 동의 (묶음 라 B3-50, docs/api-v3.md 10.4).
 *
 * Safari 확장이 확장 토큰(`Authorization: Bearer`)으로 부른다. 세션 쿠키도 받는다(runExtensionApi — 앱에서 부를 일은 없지만 막을 까닭도 없다).
 * - 본문 `{ version }`: 확장이 보여 준 위험 안내 문구 버전 → `{ ok: true }`.
 * - 자동 담기가 꺼졌으면 403 auto_cart_disabled, 받는 버전(domain/auto-cart-consent-versions.ts)이 아니면 400 invalid_input이고 남기지 않는다.
 *   첫 버전 전에는 받는 목록이 비어 있어 켜진 사람도 늘 invalid_input이다(운영에서 Safari 자동 담기가 켜지지 않음).
 * - 같은 버전의 유효한 동의가 있으면 줄을 더하지 않고 ok. 동의는 사람마다 남아 다른 아이폰에서도 다시 묻지 않는다.
 * - 동의 뒤 다음 장보기 읽기부터 채울 수량(fillQuantity)이 온다. 이 응답에는 장보기를 싣지 않는다.
 * 거두는 주소는 없다(10.4).
 */
import { agreeToAutoCartConsent } from "../../../../data/auto-cart.ts";
import { apiJson, rejectAtApiLayer } from "../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../_shared/json-body.ts";
import { runExtensionApi } from "../../_shared/run-api.ts";

export function POST(request: Request): Promise<Response> {
  return runExtensionApi(request, async (userId) => {
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const result = await agreeToAutoCartConsent(userId, body.body.version);
    if (!result.ok) return rejectAtApiLayer(result.reason);
    return apiJson(result);
  });
}
