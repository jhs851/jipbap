/**
 * 설정의 값 종류. DB 스키마(db/schema.ts), 입력 검증, 화면이 같은 목록을 쓴다.
 * 순수한 값과 타입만 둔다. DB도 Next.js도 import하지 않는다.
 */

/** 요일. 주는 월요일에 시작하므로 이 순서가 한 주의 순서다 (week_start + 0일 ~ + 6일). */
export const WEEKDAYS = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** 치팅 끼니로 고를 수 있는 끼니. 점심과 저녁뿐이다 (Q11). */
export const CHEAT_SLOTS = ["lunch", "dinner"] as const;
export type CheatSlot = (typeof CHEAT_SLOTS)[number];
