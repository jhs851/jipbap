/**
 * 재료별 쿠팡 상품 (B2-23, v2 Q20 B, docs/api-v2.md 5.5, docs/api-v3.md 12장). 부르는 곳은 쿠팡 PC 확장의 서비스 워커와
 * 앱 웹뷰 저장(묶음 라 F3-51)·"모두 담기"(F3-50)다.
 *
 * - `PUT` 본문 `{ url: string, unitAmount: number | null, productName?: string }`: 저장하거나 바꾼다. 결과에 맞춘 모양의 주소·이름이 온다.
 *   productName은 앱 웹뷰가 보낸다(B3-55). PC 확장은 보내지 않는다.
 * - 이름 없이 저장된 상품에 처음 담을 때 이름을 기억하는 것은 `POST .../coupang-product/name`(B3-55 3번, 앱만)이다.
 * - `DELETE`: 지운다. 저장한 상품이 없던 재료도 ok다.
 * - 자동 담기 권한은 보지 않는다(api-v3 12.6).
 * - 재료 id는 주소에서만 가져온다. 양의 정수 숫자가 아니면 400 invalid_input이다 (5.2와 같은 readPathId).
 * - 주소·1개의 양의 검사와 거절(200)은 data/가 한다. 잠금은 없다 (Q-EXT6).
 *
 * 쿠팡 확장도 부른다: 세션 쿠키 대신 확장 토큰(`Authorization: Bearer`)도 받는다 (v3 B3-18, runExtensionApi).
 */

import {
  removeCoupangProduct,
  saveCoupangProduct,
} from "../../../../../data/coupang-products.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../_shared/json-body.ts";
import { readPathId } from "../../../_shared/path-id.ts";
import { runExtensionApi } from "../../../_shared/run-api.ts";

export function PUT(
  request: Request,
  ctx: RouteContext<"/api/ingredients/[ingredientId]/coupang-product">,
): Promise<Response> {
  return runExtensionApi(request, async (userId) => {
    const ingredientId = readPathId((await ctx.params).ingredientId);
    if (ingredientId === null) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const input = {
      ingredientId,
      url: body.body.url,
      unitAmount: body.body.unitAmount,
      productName: body.body.productName,
    };
    return apiJson(await saveCoupangProduct(userId, input));
  });
}

export function DELETE(
  request: Request,
  ctx: RouteContext<"/api/ingredients/[ingredientId]/coupang-product">,
): Promise<Response> {
  return runExtensionApi(request, async (userId) => {
    const ingredientId = readPathId((await ctx.params).ingredientId);
    if (ingredientId === null) return rejectAtApiLayer("invalid_input");
    return apiJson(await removeCoupangProduct(userId, { ingredientId }));
  });
}
