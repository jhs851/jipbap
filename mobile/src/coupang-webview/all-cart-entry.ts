import type { ExtensionAutoCartView } from "../../../domain/auto-cart-consent.ts";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";

/**
 * 장보기의 "모두 담기" 자리 (design-v3 54.2 "보이는 조건").
 * - none: 꺼짐, 문구 버전 없는 consent_required, 상태 없음·모르는 값 → 단추와 한 줄 없음 (★7, F3-54 6번)
 * - consent: 켜졌지만 동의 없음 → "모두 담기"(수 없음, 늘 누를 수 있음) + 한 줄, 누르면 동의 시트
 * - on: 대상 n(targets)과 재고 확인 줄 m(stockTargets, 바-11). n = 0이고 m = 0일 때만 이유(empty)와 함께 누를 수 없음
 */
export type AllCartEntry =
  | { kind: "none" }
  | { kind: "consent"; serverVersion: string }
  | {
      kind: "on";
      targets: readonly ShoppingItemView[];
      /** 확인에 처음 값 0인 줄로 들 상시 재고 (n에 세지 않는다, 54.2) */
      stockTargets: readonly ShoppingItemView[];
      empty: "no-saved" | "all-carted" | "nothing" | null;
    };

/**
 * 대상 n: 살 목록의 일반 품목(분량 없는 살 것 포함) 중 상품을 저장했고, 집에 있음이 아니고,
 * 이 아이폰의 앱에서 오늘 담지 않은 것 (54.2, 20.15).
 * 재고 확인 줄 m: 상시 재고 품목 중 같은 조건인 것 (바-11, 20.15 "단추"). n = 0이어도 m ≥ 1이면 누를 수 있다(Q-V3-67 A).
 * n = 0 이유 셋은 m도 0일 때만이고, "저장한 상품"·"오늘 모두 담음"은 상시 재고까지 넣어 판단한다.
 */
export function allCartEntryOf(input: {
  autoCart: ExtensionAutoCartView | null;
  items: readonly ShoppingItemView[];
  haveAtHomeOf: (item: ShoppingItemView) => boolean;
  cartedToday: ReadonlySet<number>;
}): AllCartEntry {
  const { autoCart, items, haveAtHomeOf, cartedToday } = input;
  if (autoCart === null) return { kind: "none" };
  if (autoCart.state === "consent_required") {
    return autoCart.consentVersion === null
      ? { kind: "none" }
      : { kind: "consent", serverVersion: autoCart.consentVersion };
  }
  if (autoCart.state !== "on") return { kind: "none" };
  const saved = items.filter((item) => item.coupangProduct !== null);
  const open = saved.filter(
    (item) => !haveAtHomeOf(item) && !cartedToday.has(item.ingredientId),
  );
  const targets = open.filter((item) => item.kind !== "stock_check");
  const stockTargets = open.filter((item) => item.kind === "stock_check");
  const on = { kind: "on", targets, stockTargets } as const;
  if (open.length > 0) return { ...on, empty: null };
  if (saved.length === 0) return { ...on, empty: "no-saved" };
  const notAtHome = saved.filter((item) => !haveAtHomeOf(item));
  // open이 0이므로 집에 있음이 아닌 저장 품목은 모두 오늘 담은 것이다
  return { ...on, empty: notAtHome.length > 0 ? "all-carted" : "nothing" };
}
