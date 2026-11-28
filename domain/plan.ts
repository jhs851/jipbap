/**
 * 주간 식단의 값 종류. DB 스키마(db/schema.ts), 입력 검증, 화면이 같은 목록을 쓴다.
 * 순수한 값과 타입만 둔다. DB도 Next.js도 import하지 않는다.
 */

/** 주간 식단의 상태. 초안 / 확정. */
export const PLAN_STATUSES = ["draft", "confirmed"] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

/** 칸 하나에 무엇이 들었나. 레시피 / 치팅 / 외식 / 스킵. 레시피일 때만 레시피가 연결된다. */
export const PLAN_ITEM_KINDS = ["recipe", "cheat", "eat_out", "skip"] as const;
export type PlanItemKind = (typeof PLAN_ITEM_KINDS)[number];
