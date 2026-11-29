/**
 * `GET /api/weeks/{weekStart}/shopping-list`: 한 주의 장보기 목록 (B2-06, docs/api-v2.md 5.1).
 *
 * 웹 장보기 화면과 같은 data/ 함수(getShoppingListView)를 부르고 결과를 `view`에 그대로 싣는다.
 * 구매량, 쿠팡 검색 주소, 합산 내역, 상시 재고의 "재고 확인", "집에 있음" 체크가 들어 있다.
 * 확정된 식단이 없으면(식단 없음, 초안뿐) 오류가 아니라 view.list가 null이다.
 * 쿠팡 Chrome 확장도 이 API를 그대로 쓴다 (5.1).
 *
 * - getShoppingListView는 월요일이 아니면 예외를 던지므로 먼저 isWeekStart로 거른다 (B2-01 3번).
 * - 오늘은 getTodayForApi로 구해 넘긴다 (과거 주 여부, 7.2).
 */

import { getShoppingListView } from "../../../../../data/shopping-list.ts";
import { getTodayForApi } from "../../../../../data/today.ts";
import type { ShoppingListSuccess } from "../../../../../domain/api-responses.ts";
import { isWeekStart } from "../../../../../domain/date.ts";
import { apiJson, rejectAtApiLayer } from "../../../_shared/api-json.ts";
import { runApi } from "../../../_shared/run-api.ts";

export function GET(
  request: Request,
  ctx: RouteContext<"/api/weeks/[weekStart]/shopping-list">,
): Promise<Response> {
  return runApi(request, async () => {
    const { weekStart } = await ctx.params;
    if (!isWeekStart(weekStart)) return rejectAtApiLayer("invalid_input");
    const today = await getTodayForApi(request);
    const view = await getShoppingListView(weekStart, undefined, { today });
    const body: ShoppingListSuccess = { ok: true, view };
    return apiJson(body);
  });
}
