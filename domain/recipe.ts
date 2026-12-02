/**
 * 레시피의 값 종류. DB 스키마(db/schema.ts), 입력 검증, 화면이 같은 목록을 쓴다.
 * 순수한 값과 타입만 둔다. DB도 Next.js도 import하지 않는다.
 */

/** 끼니. 점심 / 저녁 / 간식 (SPEC 2장). 식단 칸의 끼니다. */
export const SLOTS = ["lunch", "dinner", "snack"] as const;
export type Slot = (typeof SLOTS)[number];

/**
 * 레시피가 쓰일 끼니 (v3 C-3, B3-23 "끼니 고르기"). 점심만 / 저녁만 / 점심·저녁 둘 다 / 간식.
 * 간식은 간식만이다 (간식과 점심·저녁을 함께 고를 수 없다). 식단 칸의 끼니(Slot)와 다른 값이다.
 */
export const RECIPE_MEALS = [
  "lunch",
  "dinner",
  "lunch_dinner",
  "snack",
] as const;
export type RecipeMeal = (typeof RECIPE_MEALS)[number];

/** 그 레시피를 이 끼니 칸에 넣을 수 있는가 (규칙 1). 점심 칸에는 점심만·둘 다, 저녁 칸에는 저녁만·둘 다. */
export function servesSlot(meal: RecipeMeal, slot: Slot): boolean {
  return meal === slot || (meal === "lunch_dinner" && slot !== "snack");
}

/** 레시피가 쓰일 끼니 칸들. 점심·저녁 둘 다면 점심, 저녁 순서다. */
export function slotsOfMeal(meal: RecipeMeal): Slot[] {
  return meal === "lunch_dinner" ? ["lunch", "dinner"] : [meal];
}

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
  /** 쓰일 끼니 (B3-23). 새로 고를 때는 servesSlot으로 그 칸에 맞는지 본다. */
  meal: RecipeMeal;
  /** 간식이면 null이다. */
  mainProtein: MainProtein | null;
  kcal: number;
  proteinG: number;
  /**
   * 새로 고를 수 있는가. 활성이고 휴지통에 없는 레시피만 true다 (v3 B3-21: data/가 숨긴 레시피를 false로 넘긴다).
   * 그래서 새로 짜기·교체 후보·외식 해제 채우기·일요일 초안이 숨긴 레시피를 고르지 않는다.
   */
  isActive: boolean;
  /** 휴지통에 있는가 (v3 B3-21). 식단 칸의 "휴지통" 표시에 쓴다. 없으면 false로 본다. */
  inTrash?: boolean;
  /**
   * 두 끼 레시피인가 (v3 B3-25). 풀의 kcal·proteinG는 이미 한 끼 몫(perMealValue)이다. 없으면 false로 본다.
   * 생성은 두 끼 레시피를 보통 레시피처럼 처음 끼니로만 넣는다 (남은 끼니 칸은 사용자가 고른다, B3-26).
   */
  twoMeals?: boolean;
};

/**
 * 두 끼 레시피의 한 끼 몫 (v3 B3-25, 팀 기본값 3번). 레시피에 저장한 값(폼에 넣은 값)은 두 끼 몫이고, 하루 합계·판정·목록에는 반을 쓴다.
 * 자릿수: 정수 g·kcal로, 반의 .5는 올린다 (1,401 kcal → 701, 단백질 51 g → 26). 값이 없으면(null) null. 두 끼가 아니면 그대로.
 */
export function perMealValue<T extends number | null>(
  value: T,
  twoMeals: boolean,
): T {
  if (value === null || !twoMeals) return value;
  return Math.round(value / 2) as T;
}

/**
 * 가벼운 저녁 메뉴 (SPEC 3장 규칙 6과 "규칙 해석"). 일요일 저녁에 먼저 고른다.
 * 스키마에 "가벼운 메뉴" 표시가 없어서 SPEC이 정한 이름으로 가린다.
 */
export const LIGHT_DINNER_NAMES: readonly string[] = [
  "닭가슴살 스테이크 + 밥",
  "대구 구이 + 밥",
];
