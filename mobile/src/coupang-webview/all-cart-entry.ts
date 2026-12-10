import type { ExtensionAutoCartView } from "../../../domain/auto-cart-consent.ts";
import type { ShoppingItemView } from "../../../domain/shopping-list-view.ts";

/**
 * 장보기의 "모두 담기" 자리 (design-v3 54.2 "보이는 조건").
 * - none: 꺼짐, 문구 버전 없는 consent_required, 상태 없음·모르는 값 → 단추와 한 줄 없음 (★7, F3-54 6번)
 * - consent: 켜졌지만 동의 없음 → "모두 담기"(수 없음, 늘 누를 수 있음) + 한 줄, 누르면 동의 시트
 * - on: 대상 수 n. n = 0이면 이유(empty)와 함께 누를 수 없음
 */
export type AllCartEntry =
  | { kind: "none" }
  | { kind: "consent"; serverVersion: string }
  | {
      kind: "on";
      targets: readonly ShoppingItemView[];
      empty: "no-saved" | "all-carted" | "nothing" | null;
    };

/**
 * 대상: 살 목록의 일반 품목(분량 없는 살 것 포함) 중 상품을 저장했고, 집에 있음이 아니고,
 * 이 아이폰의 앱에서 오늘 담지 않은 것 (54.2, 20.15). 재고 확인 품목은 빠진다.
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
  const buyable = items.filter((item) => item.kind !== "stock_check");
  const saved = buyable.filter((item) => item.coupangProduct !== null);
  const targets = saved.filter(
    (item) => !haveAtHomeOf(item) && !cartedToday.has(item.ingredientId),
  );
  if (targets.length > 0) return { kind: "on", targets, empty: null };
  if (saved.length === 0) return { kind: "on", targets, empty: "no-saved" };
  const notAtHome = saved.filter((item) => !haveAtHomeOf(item));
  const allCarted =
    notAtHome.length > 0 &&
    notAtHome.every((item) => cartedToday.has(item.ingredientId));
  return { kind: "on", targets, empty: allCarted ? "all-carted" : "nothing" };
}
