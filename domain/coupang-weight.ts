/**
 * 쿠팡 검색어에 무게를 붙인다 (B2-25, SPEC 9장 v2, v2 Q54~Q57, docs/v2-plan.md 6.6).
 *
 * - 필요량을 공통 판매 단계 300g·500g·1kg 중 "필요량의 90% 이상인 가장 작은 단계"에 맞춘다. 1 kg을 넘으면 1kg이다 (Q54 나, Q55 A).
 *   예: 510 g → "500g", 380 g → "500g", 330 g → "300g", 1,050 g → "1kg", 1,400 g → "1kg".
 * - g 단위 일반 품목만 붙인다. 개·모·봉·쪽·스쿱·ml 품목, 분량 없는 살 것(v3 B3-34), 상시 재고("재고 확인")는 그대로다 (Q56 A).
 * - 저장된 검색어에 이미 무게가 있으면(예: "닭가슴살 1kg") 붙이지 않는다. 무게가 두 번 붙지 않게 한다 (B2-25 5번).
 * - 앱용 API와 쿠팡 확장의 링크에만 쓴다. 웹 장보기 화면의 링크는 v1 그대로다 (Q57 A).
 */
import type { IngredientUnit } from "./ingredient.ts";

/** 공통 판매 단계 (g)와 검색어에 붙일 글자. 작은 것부터. */
const WEIGHT_STEPS = [
  { grams: 300, label: "300g" },
  { grams: 500, label: "500g" },
  { grams: 1000, label: "1kg" },
] as const;

export type CoupangWeightLabel = (typeof WEIGHT_STEPS)[number]["label"];

/**
 * 필요량(g)에 맞는 판매 단계의 글자. 단계가 필요량의 90% 이상이면 그 단계를 고른다.
 * 소수 오차를 피하려고 "단계 × 10 ≥ 필요량 × 9"로 비교한다. 어느 단계도 모자라면(1,111 g 이상) 가장 큰 단계(1kg)다.
 */
export function coupangWeightLabel(neededGrams: number): CoupangWeightLabel {
  const step = WEIGHT_STEPS.find(
    (candidate) => candidate.grams * 10 >= neededGrams * 9,
  );
  return (step ?? WEIGHT_STEPS[WEIGHT_STEPS.length - 1]).label;
}

/** 숫자 바로 뒤(띄어쓰기 허용)에 g·kg·그램·킬로가 오면 무게가 적힌 검색어로 본다. 예: "1kg", "500 g", "1.5kg", "300그램". */
const WEIGHT_IN_QUERY = /\d\s*(?:kg|g|그램|킬로)(?![a-z])/i;

export function hasWeightInQuery(query: string): boolean {
  return WEIGHT_IN_QUERY.test(query);
}

/**
 * 장보기 품목의 검색어에 무게를 붙인다. 검색어가 비어 있으면 재료 이름이 검색어다 (coupang-link.ts와 같은 규칙).
 * g 단위 일반 품목이 아니거나 검색어에 이미 무게가 있으면 검색어를 그대로 돌려준다.
 */
export function coupangQueryWithWeight(input: {
  query: string;
  ingredientName: string;
  item:
    | { kind: "quantity"; unit: IngredientUnit; neededAmount: number }
    | { kind: "no_amount" | "stock_check" };
}): string {
  const query = input.query.trim() === "" ? input.ingredientName : input.query;
  const { item } = input;
  if (item.kind !== "quantity" || item.unit !== "g") return query;
  if (hasWeightInQuery(query)) return query;
  return `${query} ${coupangWeightLabel(item.neededAmount)}`;
}
