/**
 * 레시피의 값 종류. DB 스키마(db/schema.ts), 입력 검증, 화면이 같은 목록을 쓴다.
 * 순수한 값과 타입만 둔다. DB도 Next.js도 import하지 않는다.
 */

/** 끼니. 점심 / 저녁 / 간식 (SPEC 2장). */
export const SLOTS = ["lunch", "dinner", "snack"] as const;
export type Slot = (typeof SLOTS)[number];

/** 주 단백질 분류. 소 / 돼지 / 닭 / 해산물 / 두부. 규칙 3과 4가 함께 쓴다 (Q2). 간식은 분류가 없다. */
export const MAIN_PROTEINS = [
  "beef",
  "pork",
  "chicken",
  "seafood",
  "tofu",
] as const;
export type MainProtein = (typeof MAIN_PROTEINS)[number];

/**
 * 레시피 풀의 레시피 하나. 식단 생성, 하루 판정, 교체 후보가 쓰는 값만 담는다.
 * 비활성 레시피도 풀에 넣어 넘긴다. 저장된 식단에는 비활성 레시피가 남아 있을 수 있어서다 (S5).
 * 새로 고를 때는 활성(isActive)인 것만 쓴다.
 */
export type PoolRecipe = {
  id: number;
  name: string;
  slot: Slot;
  /** 간식이면 null이다. */
  mainProtein: MainProtein | null;
  kcal: number;
  proteinG: number;
  isActive: boolean;
};

/**
 * 가벼운 저녁 메뉴 (SPEC 3장 규칙 6과 "규칙 해석"). 일요일 저녁에 먼저 고른다.
 * 스키마에 "가벼운 메뉴" 표시가 없어서 SPEC이 정한 이름으로 가린다.
 */
export const LIGHT_DINNER_NAMES: readonly string[] = [
  "닭가슴살 스테이크 + 밥",
  "대구 구이 + 밥",
];
