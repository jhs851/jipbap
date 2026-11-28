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
 * 분량의 단위 (SPEC 7장).
 * 김치처럼 분량을 정하지 않는 상시 재고 품목은 단위가 없다(null). 그래서 이 목록에 "없음"은 넣지 않는다.
 */
export const INGREDIENT_UNITS = ["g", "개", "모", "봉", "스쿱", "쪽"] as const;
export type IngredientUnit = (typeof INGREDIENT_UNITS)[number];
