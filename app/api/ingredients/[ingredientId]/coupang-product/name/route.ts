/**
 * `POST /api/ingredients/{ingredientId}/coupang-product/name`: 이름 없이 저장된 쿠팡 상품에 이름을 기억한다
 * (묶음 라 B3-55 3번, A-1, docs/api-v3.md 12.4).
 *
 * 앱 웹뷰 "모두 담기"가 이름 없는 상품(PC 확장이나 B3-55 전에 저장한 것)을 처음 담을 때 열린 상품 이름을 보낸다(F3-50 5번).
 * - 본문 `{ url: string, productName: string }` → `{ ok: true, remembered: boolean }`.
 *   저장한 주소가 보낸 주소와 같고 이름이 비어 있을 때만 적는다. 주소·1개의 양은 바꾸지 않는다. 조건이 안 맞으면 remembered: false.
 * - 항목 거절(200): invalid_input(재료 번호), invalid_product_url, invalid_product_name, unknown_ingredient(다른 사람의 재료 포함).
 * - 앱만 부르므로 세션 쿠키만 받는다(runApi — 확장 토큰은 401). 자동 담기 권한은 보지 않는다(12.6).
 */
import { rememberCoupangProductName } from "../../../../../../data/coupang-products.ts";
import { apiJson, rejectAtApiLayer } from "../../../../_shared/api-json.ts";
import { readJsonObjectBody } from "../../../../_shared/json-body.ts";
import { readPathId } from "../../../../_shared/path-id.ts";
import { runApi } from "../../../../_shared/run-api.ts";

export function POST(
  request: Request,
  ctx: RouteContext<"/api/ingredients/[ingredientId]/coupang-product/name">,
): Promise<Response> {
  return runApi(request, async (userId) => {
    const ingredientId = readPathId((await ctx.params).ingredientId);
    if (ingredientId === null) return rejectAtApiLayer("invalid_input");
    const body = await readJsonObjectBody(request);
    if (!body.ok) return rejectAtApiLayer(body.reason);
    const input = {
      ingredientId,
      url: body.body.url,
      productName: body.body.productName,
    };
    return apiJson(await rememberCoupangProductName(userId, input));
  });
}
