/**
 * 주간 식단의 값 종류. DB 스키마(db/schema.ts), 입력 검증, 화면이 같은 목록을 쓴다.
 * 순수한 값과 타입만 둔다. DB도 Next.js도 import하지 않는다.
 */
import type { Slot } from "./recipe.ts";

/** 주간 식단의 상태. 초안 / 확정. */
export const PLAN_STATUSES = ["draft", "confirmed"] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

/** 칸 하나에 무엇이 들었나. 레시피 / 치팅 / 외식 / 스킵. 레시피일 때만 레시피가 연결된다. */
export const PLAN_ITEM_KINDS = ["recipe", "cheat", "eat_out", "skip"] as const;
export type PlanItemKind = (typeof PLAN_ITEM_KINDS)[number];

/** 하루 안에서 끼니의 순서. 점심 → 간식 → 저녁. 주간 식단의 칸은 날짜순, 같은 날은 이 순서로 놓인다. */
export const DAY_SLOTS = [
  "lunch",
  "snack",
  "dinner",
] as const satisfies readonly Slot[];

/** 칸 하나를 가리키는 값. 날짜는 YYYY-MM-DD 문자열이다. */
export type MealRef = {
  date: string;
  slot: Slot;
};

/** 칸 하나에 든 것. 레시피일 때만 recipeId가 있다 (DB의 plan_items와 같은 규칙). */
export type PlanItem = MealRef &
  (
    | {
        kind: "recipe";
        recipeId: number;
        /**
         * 남은 끼니 칸이면 그 처음 끼니 (v3 B3-26, domain/leftover.ts). 같은 주의 칸이고 recipeId는 처음 끼니와 같다.
         * 장보기에 재료를 더하지 않는다. 없으면(생략·null) 보통 칸이다.
         */
        leftoverOf?: MealRef | null;
      }
    | { kind: Exclude<PlanItemKind, "recipe">; recipeId: null }
  );

/** 한 주의 식단. items는 7일 × 3끼 = 21칸이다. */
export type WeekPlan = {
  /** 그 주의 월요일. */
  weekStart: string;
  items: readonly PlanItem[];
};

/** 생성할 때 비워 둘 칸 (규칙 7). 치팅은 설정에서 정해지므로 여기에 넣지 않는다. */
export type FixedMeal = MealRef & {
  kind: "eat_out" | "skip";
};

/**
 * 앞뒤 주와 맞닿은 날의 메뉴 이름 (규칙 2의 주 경계 검사, Q1·N3).
 * 그 주의 식단이 저장돼 있지 않으면 빈 배열을 넘긴다. 간식 이름은 넣지 않는다.
 */
export type WeekBoundary = {
  /** 앞 주 일요일의 점심·저녁 메뉴 이름. */
  previousSundayMenuNames: readonly string[];
  /** 뒤 주 월요일의 점심·저녁 메뉴 이름. */
  nextMondayMenuNames: readonly string[];
};
