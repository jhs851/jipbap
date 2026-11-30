/**
 * 장보기 "집에 있음" 체크 저장(B-17)의 결과 타입. data/shopping-list.ts의 saveShoppingCheck가 돌려준다.
 * 거절은 예외가 아니라 값으로 오고, 사유는 문구가 아니라 코드다 (docs/archive/api.md 6장, 17장).
 *
 * - invalid_input: 주, 재료 id, 체크 값의 모양이 틀렸다. 화면이 받은 값을 그대로 보내면 나오지 않는다.
 * - past_week: 과거 주의 장보기는 보기 전용이다 (L4). 저장돼 있던 체크는 그대로다.
 * - no_confirmed_plan: 그 주에 확정된 식단이 없다 (식단이 없거나 초안뿐. getShoppingListViewForApp의 list: null과 같은 경우).
 * - unknown_ingredient: 그런 재료가 없다.
 */
export const SHOPPING_CHECK_REFUSALS = [
  "invalid_input",
  "past_week",
  "no_confirmed_plan",
  "unknown_ingredient",
] as const;
export type ShoppingCheckRefusal = (typeof SHOPPING_CHECK_REFUSALS)[number];

/** saveShoppingCheck의 입력. 값은 getShoppingListViewForApp가 준 weekStart, ingredientId를 그대로 돌려보낸다. */
export type SaveShoppingCheckInput = {
  /** 그 주의 월요일 (YYYY-MM-DD). */
  weekStart: string;
  ingredientId: number;
  /** true면 "집에 있음" 체크, false면 해제. */
  haveAtHome: boolean;
};

export type SaveShoppingCheckResult =
  | { ok: true }
  | { ok: false; reason: ShoppingCheckRefusal };
