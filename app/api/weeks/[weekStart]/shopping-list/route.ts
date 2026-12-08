/**
 * `GET /api/weeks/{weekStart}/shopping-list`: 한 주의 장보기 목록 (B2-06, docs/api-v2.md 5.1).
 *
 * data/의 getShoppingListViewForApp을 부르고 결과를 `view`에 그대로 싣는다. 웹 장보기 화면의 getShoppingListView와 같고,
 * g 단위 일반 품목의 쿠팡 검색어에만 판매 단계 무게("돼지 목살 구이용 500g")가 붙는다 (B2-25, v2 Q54~Q57).
 * 구매량, 쿠팡 검색 주소, 합산 내역, 상시 재고의 "재고 확인", "집에 있음" 체크가 들어 있다.
 * 확정된 식단이 없으면(식단 없음, 초안뿐) 오류가 아니라 view.list가 null이다.
 * 쿠팡 Chrome 확장도 이 API를 그대로 쓴다 (5.1).
 *
 * - getShoppingListViewForApp은 월요일이 아니면 예외를 던지므로 먼저 isWeekStart로 거른다 (B2-01 3번).
 * - 오늘은 getTodayForApi로 구해 넘긴다 (과거 주 여부, 7.2).
 *
 * 쿠팡 확장도 부른다: 세션 쿠키 대신 확장 토큰(`Authorization: Bearer`)도 받는다 (v3 B3-18, runExtensionApi).
 * 확장 토큰으로 부르면 `autoCart`(자동 담기 상태)가 붙고, 그 상태가 on이 아니면 품목의 채울 수량(fillQuantity)을 모두 null로 준다
 * (묶음 라 B3-49, docs/api-v3.md 10.3). 앱(세션 쿠키)으로 부르면 `autoCart`가 없고 응답은 그대로다.
 */

import { readExtensionAutoCart } from "../../../../../data/auto-cart.ts";
import { getShoppingListViewForApp } from "../../../../../data/shopping-list.ts";
import { getTodayForApi } from "../../../../../data/today.ts";
import type { ShoppingListSuccess } from "../../../../../domain/api-responses.ts";
import { withAutoCartValues } from "../../../../../domain/auto-cart-consent.ts";
import { isWeekStart } from "../../../../../domain/date.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { runExtensionApi } from "../../../_shared/run-api.ts";

export function GET(
  request: Request,
  ctx: RouteContext<"/api/weeks/[weekStart]/shopping-list">,
): Promise<Response> {
  return runExtensionApi(request, async (userId, caller) => {
    const { weekStart } = await ctx.params;
    if (!isWeekStart(weekStart)) return rejectAtApiLayer("invalid_input");
    const today = await getTodayForApi(request);
    const view = await getShoppingListViewForApp(userId, weekStart, undefined, {
      today,
    });
    if (caller === "app") {
      const body: ShoppingListSuccess = { ok: true, view };
      return apiJson(body);
    }
    const autoCart = await readExtensionAutoCart(userId, caller);
    const body: ShoppingListSuccess = {
      ok: true,
      view: withAutoCartValues(view, autoCart),
      autoCart,
    };
    return apiJson(body);
  });
}
