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
