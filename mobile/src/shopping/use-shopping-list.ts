import { useQuery } from "@tanstack/react-query";
import type { ShoppingListSuccess } from "../../../domain/api-responses.ts";
import type { ExtensionAutoCartView } from "../../../domain/auto-cart-consent.ts";
import type { ShoppingListView } from "../../../domain/shopping-list-view.ts";
import { requestApi } from "../api/request-api";
import { writeLastAutoCartState } from "../coupang-webview/last-auto-cart-state";

/** 장보기 응답에서 앱이 쓰는 것: 목록과 자동 담기 상태(B3-54가 앱 세션에 줄 때만, 없으면 null) */
export type ShoppingListData = {
  view: ShoppingListView;
  autoCart: ExtensionAutoCartView | null;
};

/** 한 주 장보기 목록의 캐시 열쇠. 식단 쓰기 뒤 ["shopping-list"]로 한꺼번에 무효로 한다 (plan-refresh.ts). */
export function shoppingListQueryKey(weekStart: string) {
  return ["shopping-list", weekStart] as const;
}

export async function fetchShoppingList(
  weekStart: string,
): Promise<ShoppingListData> {
  const result = await requestApi<ShoppingListSuccess>(
    `/api/weeks/${weekStart}/shopping-list`,
  );
  if (result.kind !== "success") {
    throw new Error(`장보기를 불러오지 못했다: ${weekStart}`);
  }
  const autoCart = result.body.autoCart ?? null;
  // 로그아웃 경고창 본문을 고를 때 쓴다 (design-v3 54.10)
  if (autoCart !== null) writeLastAutoCartState(autoCart.state);
  return { view: result.body.view, autoCart };
}

/**
 * 한 주 장보기 목록 (`GET /api/weeks/{weekStart}/shopping-list`, docs/api-v2.md 5.1).
 * 구매량·쿠팡 주소·합산 내역·집에 있음은 서버 값 그대로다. 주가 정해지지 않았으면 부르지 않는다.
 * 자동 담기 상태(`autoCart`, design-v3 54.2)도 함께 둔다.
 */
export function useShoppingList(weekStart: string | null) {
  return useQuery({
    queryKey: shoppingListQueryKey(weekStart ?? ""),
    queryFn: () => fetchShoppingList(weekStart ?? ""),
    enabled: weekStart !== null,
  });
}
