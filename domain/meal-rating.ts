/**
 * v2 A3 먹은 뒤 평가 (B2-13, v2 Q12·Q37·Q38). 값과 타입, 평가할 수 있는 칸인지 판단하는 순수 함수를 둔다.
 *
 * - 평가는 "또 먹을래"(again)와 "별로"(meh) 둘이다. 한 끼에 하나만 남고, 다시 고르면 바뀌고, 지울 수 있다 (Q38).
 * - 평가할 수 있는 끼니: **이번 주의 오늘과 지난 날**의 **점심·저녁 레시피 칸**뿐이다.
 *   간식은 평가하지 않는다 (Q37). 미래 끼니, 치팅·외식·스킵 칸, 과거 주(보기 전용, Q38)는 거절한다.
 * - 평가는 그 칸에 그때 들어 있던 레시피에 붙는다. 칸의 레시피가 나중에 바뀌면(교체, 새로 짜기) 그 평가는
 *   화면에 보이지 않고 이력에도 세지 않는다. 같은 레시피로 돌아오면 다시 보인다.
 * - 메뉴별 이력은 레시피 이름으로 묶는다 (SPEC 3장 규칙 2·9가 메뉴 이름 기준이다). 그래서 점심 "돼지 목살 구이 + 밥"과
 *   저녁 "돼지 목살 구이 + 밥"은 같은 메뉴로 센다. 레시피를 비활성화하거나 이름을 고쳐도 평가는 남고(레시피 id로 붙어 있다),
 *   이름을 고치면 새 이름으로 센다 (B2-13 4·5번).
 * - 평가가 생성·교체 후보에 쓰이는 방법은 B2-14에서 정한다 (Q12: "별로"는 빈도만 낮춘다).
 */
import { isDateString, weekStartOf } from "./date.ts";
import type { MealRef, PlanItem } from "./plan.ts";
import { SLOTS, type Slot } from "./recipe.ts";
import { weekPeriodOf } from "./week-period.ts";

/** 평가 값. again: 또 먹을래, meh: 별로. */
export const MEAL_RATINGS = ["again", "meh"] as const;
export type MealRating = (typeof MEAL_RATINGS)[number];

/** 평가할 수 있는 끼니 (Q37: 간식 제외). */
export const RATEABLE_SLOTS = ["lunch", "dinner"] as const;

/**
 * 평가 저장·지우기가 거절되는 사유.
 * - invalid_input: 날짜·끼니·평가 값의 모양이 틀림
 * - past_week: 과거 주는 보기 전용이다 (Q38, v1 N1)
 * - future_meal: 아직 오지 않은 끼니다 (오늘보다 뒤의 날짜)
 * - snack_not_rated: 간식은 평가하지 않는다 (Q37)
 * - no_plan: 그 주에 저장된 식단이 없다
 * - cheat_cell: 치팅 칸이다
 * - not_recipe_cell: 외식·스킵 칸이다
 */
export const RATING_REFUSALS = [
  "invalid_input",
  "past_week",
  "future_meal",
  "snack_not_rated",
  "no_plan",
  "cheat_cell",
  "not_recipe_cell",
] as const;
export type RatingRefusal = (typeof RATING_REFUSALS)[number];

/** 화면용 칸에 붙는 "평가할 수 없는 이유". 모양이 틀린 입력과 식단 없음은 칸에서 생기지 않는다. */
export type RatingLock = Exclude<RatingRefusal, "invalid_input" | "no_plan">;

/** 평가 저장의 입력: 칸(date, slot)과 평가. */
export type SaveMealRatingInput = MealRef & { rating: MealRating };

/** 평가 저장(saveMealRating)의 결과. */
export type SaveMealRatingResult =
  | { ok: true; rating: MealRating }
  | { ok: false; reason: RatingRefusal };

/** 평가 지우기(clearMealRating)의 결과. 평가가 없던 칸을 지워도 ok다. */
export type ClearMealRatingResult =
  | { ok: true }
  | { ok: false; reason: RatingRefusal };

/** 저장된 평가 하나. recipeId는 평가할 때 그 칸에 있던 레시피다. */
export type StoredMealRating = MealRef & {
  recipeId: number;
  rating: MealRating;
};

/** 메뉴별 평가 횟수 (B2-13 4번). name은 레시피의 지금 이름이다. */
export type MenuRatingCount = {
  name: string;
  again: number;
  meh: number;
};

export function isMealRating(value: unknown): value is MealRating {
  return MEAL_RATINGS.some((rating) => rating === value);
}

/** 모양 검사: 칸 날짜와 끼니. 맞으면 MealRef, 아니면 null. */
export function readRatingTarget(input: unknown): MealRef | null {
  if (typeof input !== "object" || input === null) return null;
  const { date, slot } = input as Record<string, unknown>;
  if (!isDateString(date)) return null;
  if (!SLOTS.some((known) => known === slot)) return null;
  return { date, slot: slot as Slot };
}

/**
 * 날짜·끼니만으로 정해지는 거절 (식단을 읽기 전에 판단한다). 평가할 수 있는 날짜·끼니면 null.
 * 순서: 과거 주 → 미래 끼니 → 간식.
 */
export function ratingLockByDate(
  target: MealRef,
  today: string,
): Extract<RatingLock, "past_week" | "future_meal" | "snack_not_rated"> | null {
  if (weekPeriodOf(weekStartOf(target.date), today) === "past") {
    return "past_week";
  }
  if (target.date > today) return "future_meal";
  if (!RATEABLE_SLOTS.some((slot) => slot === target.slot)) {
    return "snack_not_rated";
  }
  return null;
}

/** 칸 하나를 평가할 수 없는 이유. 평가할 수 있으면 null. 화면용 칸(ratingLock)과 저장이 같은 판단을 쓴다. */
export function ratingLockOf(item: PlanItem, today: string): RatingLock | null {
  const byDate = ratingLockByDate(item, today);
  if (byDate !== null) return byDate;
  if (item.kind === "cheat") return "cheat_cell";
  if (item.kind !== "recipe") return "not_recipe_cell";
  return null;
}

/** 칸에 보일 평가: 저장된 평가 중 그 칸의 지금 레시피에 붙은 것. 없으면 null. */
export function ratingOf(
  item: PlanItem,
  ratings: readonly StoredMealRating[],
): MealRating | null {
  if (item.kind !== "recipe") return null;
  const found = ratings.find(
    (rating) =>
      rating.date === item.date &&
      rating.slot === item.slot &&
      rating.recipeId === item.recipeId,
  );
  return found?.rating ?? null;
}

/**
 * 평가를 생성의 메뉴 무게로 바꾼다 (B2-14, v2 Q12·Q53). 한 주에 그 메뉴가 한 번 나올 때마다 곱하는 값이다.
 * - 무게 = 2^(또 먹을래 횟수 − 별로 횟수). 별로 2번이면 1/4, 또 먹을래 2번이면 4. 평가가 같으면(차이 0) 1이라 넣지 않는다.
 * - 차이는 ±4에서 멈춘다 (1/16 ~ 16). 별로가 아무리 많아도 무게가 0이 되지 않는다: 빈도만 낮추고 빼지 않는다 (Q12).
 * - 생성은 규칙 5·4·6·9를 모두 같은 수준으로 지키는 길들 가운데서만 이 무게로 고른다 (domain/week-search.ts, Q53).
 */
export const RATING_WEIGHT_BASE = 2;
export const RATING_WEIGHT_MAX_STEPS = 4;

export function menuWeightsOf(
  history: readonly MenuRatingCount[],
): Map<string, number> {
  const weights = new Map<string, number>();
  for (const menu of history) {
    const steps = Math.max(
      -RATING_WEIGHT_MAX_STEPS,
      Math.min(RATING_WEIGHT_MAX_STEPS, menu.again - menu.meh),
    );
    if (steps !== 0) weights.set(menu.name, RATING_WEIGHT_BASE ** steps);
  }
  return weights;
}
