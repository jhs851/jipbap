/**
 * 재료의 값 종류. DB 스키마(db/schema.ts), 입력 검증, 화면이 같은 목록을 쓴다.
 * 순수한 값과 타입만 둔다. DB도 Next.js도 import하지 않는다.
 */

/** 장보기 카테고리. 단백질 / 탄수화물 / 채소·양념 (SPEC 5장-2). */
export const INGREDIENT_CATEGORIES = [
  "protein",
  "carb",
  "veg_seasoning",
] as const;
export type IngredientCategory = (typeof INGREDIENT_CATEGORIES)[number];

/**
 * 분량의 단위 (SPEC 7장). ml은 v3 C-6(B3-30, decisions 291행)에서 더했다: 액체(간장·맛술·식초·기름·물엿)는 ml, 가루·장은 g.
 * 김치처럼 분량을 정하지 않는 상시 재고 품목은 단위가 없다(null). 그래서 이 목록에 "없음"은 넣지 않는다.
 */
export const INGREDIENT_UNITS = [
  "g",
  "ml",
  "개",
  "모",
  "봉",
  "스쿱",
  "쪽",
] as const;
export type IngredientUnit = (typeof INGREDIENT_UNITS)[number];

/**
 * 무게·부피로 재는 단위(g, ml)인가. 이 단위는 영양 기준이 100 단위(100 g당, 100 ml당)이고, 쿠팡 채울 수량이
 * "필요량의 90%" 규칙이다 (v2 Q60, v3 291행). 그 밖의 단위(개·모·봉·스쿱·쪽)는 1단위 기준, 올림이다.
 */
export function isMeasuredUnit(unit: IngredientUnit): boolean {
  return unit === "g" || unit === "ml";
}
