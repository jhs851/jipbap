/**
 * 설정의 값 종류. DB 스키마(db/schema.ts), 입력 검증, 화면이 같은 목록을 쓴다.
 * 순수한 값과 타입만 둔다. DB도 Next.js도 import하지 않는다.
 */

import type { RatingReminders } from "./rating-reminder.ts";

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

/** 하루 영양 기준. 설정에서 바꿀 수 있는 값이라 로직 안에 숫자로 적지 않고 항상 입력으로 받는다 (B-05 5번). */
export type NutritionStandard = {
  /** 하루 칼로리 기준 (kcal). */
  dailyKcal: number;
  /** 하루 단백질 기준 (g). */
  dailyProteinG: number;
};

/** 설정 전체. 식단 생성은 기준과 치팅 위치를 함께 받는다. */
export type Settings = NutritionStandard & {
  cheatWeekday: Weekday;
  cheatSlot: CheatSlot;
};

/**
 * 앱용 API가 돌려주는 설정 (GET /api/settings, B2-12). v1 Settings에 v2 항목을 더했다.
 * 식단 생성·판정은 Settings만 받는다. 더한 항목은 생성에 쓰지 않는다 (v2 Q21, Q32).
 */
export type SettingsView = Settings & {
  /** 싫어하는 재료 자유 문장 (D1, B2-12). 비어 있을 수 있다. */
  dislikedIngredients: string;
  /** 하루 탄수화물 기준 g (A4, B2-10). 기본 150. 보여 주기만 한다. */
  dailyCarbG: number;
  /** 하루 지방 기준 g (A4, B2-10). 기본 50. 보여 주기만 한다. */
  dailyFatG: number;
  /** 끼니 뒤 평가 요청 알림의 점심·저녁 켜짐과 시각 (B2-35, domain/rating-reminder.ts). 알림은 앱이 예약한다. */
  ratingReminders: RatingReminders;
};
