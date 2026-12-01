/**
 * 확장이 보여 줄 장보기 (F2-28 2번·8번, Q51 decisions.md 2026-11-30).
 *
 * 주를 고르지 않았으면: 다음 주가 확정돼 있으면 다음 주, 아니면 이번 주.
 * `GET /api/today`로 이번 주를 받고, 다음 주 장보기를 읽어 `list`가 null(확정된 식단 없음)이면 이번 주를 읽는다
 * (docs/api-v2.md 5.1 끝의 "쿠팡 Chrome 확장도 이 API를 그대로 쓴다").
 * 다음 주 읽기가 실패하면 이번 주로 넘어가지 않고 오류로 둔다 (실패를 "다음 주 식단 없음"으로 오해하지 않게).
 * 주를 골랐으면(주 넘기기) 그 주만 읽는다. 열어봄(opened)은 서비스 워커가 답할 때 채운다 (handle-message.ts).
 */
import type {
  ShoppingListSuccess,
  TodaySuccess,
} from "../../../domain/api-responses.ts";
import { addDays } from "../../../domain/date.ts";
import type { ShoppingViewResult } from "../messages.ts";
import { type RequestApiDeps, requestApi } from "./request-api.ts";

function shoppingListPath(weekStart: string): string {
  return `/api/weeks/${weekStart}/shopping-list`;
}

export async function loadShoppingView(
  deps: RequestApiDeps,
  requestedWeekStart?: string,
): Promise<ShoppingViewResult> {
  const today = await requestApi<TodaySuccess>("/api/today", deps);
  if (today.kind !== "success") return { kind: "unexpected" };
  const thisWeekStart = today.body.weekStart;

  const firstWeek = requestedWeekStart ?? addDays(thisWeekStart, 7);
  const first = await requestApi<ShoppingListSuccess>(
    shoppingListPath(firstWeek),
    deps,
  );
  // 연결이 끝남 (401·403 auto_cart_disabled): 토큰은 request-api가 auth.signedOut으로 이미 지웠다 (design-v3 35.4)
  if (first.kind === "signed-out") return { kind: "signed-out" };
  if (first.kind !== "success") return { kind: "unexpected" };
  if (requestedWeekStart !== undefined || first.body.view.list !== null) {
    return {
      kind: "ready",
      view: first.body.view,
      thisWeekStart,
      opened: [],
      cartMarks: [],
    };
  }

  const thisWeek = await requestApi<ShoppingListSuccess>(
    shoppingListPath(thisWeekStart),
    deps,
  );
  if (thisWeek.kind === "signed-out") return { kind: "signed-out" };
  if (thisWeek.kind !== "success") return { kind: "unexpected" };
  return {
    kind: "ready",
    view: thisWeek.body.view,
    thisWeekStart,
    opened: [],
    cartMarks: [],
  };
}
