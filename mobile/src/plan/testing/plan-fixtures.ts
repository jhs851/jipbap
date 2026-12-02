/**
 * 식단 화면 테스트용 서버 응답 (WeekPlanView). 값은 서버가 줄 값을 손으로 적은 것이다.
 * 앱은 합계·판정을 다시 계산하지 않으므로 테스트도 서버가 준 값이 그대로 보이는지만 본다.
 */
import {
  addDays,
  daysBetween,
  weekDates,
  weekdayOf,
  weekStartOf,
} from "../../../../domain/date.ts";
import type { DayVerdict } from "../../../../domain/day-verdict.ts";
import {
  type MealRating,
  type RatingLock,
  ratingLockByDate,
} from "../../../../domain/meal-rating.ts";
import type { PlanStatus } from "../../../../domain/plan.ts";
import type { MainProtein, Slot } from "../../../../domain/recipe.ts";
import type { WeekPeriod } from "../../../../domain/week-period.ts";
import type {
  DayView,
  LeftoverView,
  MealView,
  WeekPlanView,
} from "../../../../domain/week-plan-view.ts";

type MealSpec =
  | {
      name: string;
      kcal: number;
      proteinG: number;
      rating?: MealRating;
      /** 두 끼 레시피 (v3 B3-25) */
      twoMeals?: boolean;
      /** 그림을 정할 값 (v3 B3-27) */
      mainProtein?: MainProtein | null;
      /** 처음 끼니·남은 끼니 칸 (v3 B3-26) */
      leftover?: LeftoverView;
    }
  | "cheat"
  | "eat_out"
  | "skip";

/** 교체 후보 하나 (서버의 swapCandidates). snackTo가 있으면 간식이 함께 바뀌는 후보 */
export type CandidateSpec = {
  name: string;
  kcal: number;
  proteinG: number;
  staysMissed?: boolean;
  snackTo?: string;
};

export type DaySpec = {
  lunch?: MealSpec;
  snack?: MealSpec;
  dinner?: MealSpec;
  verdict?: Partial<DayVerdict>;
  candidates?: Partial<Record<Slot, readonly CandidateSpec[]>>;
  /** 하루 탄수·지방 합계 (서버 값, 13.2). 없으면 값 없음 */
  carbFat?: { carbG: number | null; fatG: number | null; estimated: boolean };
};

/** 적지 않은 칸의 메뉴 (가짜 서버의 평가 저장도 이 값을 쓴다) */
export const DEFAULT_MEALS: Record<Slot, MealSpec> = {
  lunch: { name: "소고기 안심 + 밥", kcal: 650, proteinG: 53 },
  snack: { name: "셰이크 2스쿱 + 바나나", kcal: 340, proteinG: 50 },
  dinner: { name: "돼지 목살 구이 + 밥", kcal: 695, proteinG: 58 },
};

/** 탄수·지방(A4, B2-10·11)을 적지 않은 칸·날은 값 없음으로 둔다. */
const NO_CARB_FAT = { carbG: null, fatG: null, estimated: false } as const;

/**
 * 평가할 수 없는 이유 (A3, B2-13). 서버가 칸마다 주는 값을 서버와 같은 판단(domain/meal-rating.ts)으로 만든다.
 * 앱은 이 값을 그대로 쓰고 날짜로 다시 판단하지 않는다 (design-v2 12.2).
 */
function ratingLockFor(
  date: string,
  slot: Slot,
  spec: MealSpec,
  today: string,
): RatingLock | null {
  const byDate = ratingLockByDate({ date, slot }, today);
  if (byDate !== null) return byDate;
  if (spec === "cheat") return "cheat_cell";
  if (typeof spec === "string") return "not_recipe_cell";
  return null;
}

/** 레시피 이름마다 같은 id (교체 요청의 recipeId로 다시 찾는다) */
const recipeIds = new Map<string, number>();
export function recipeIdOf(name: string): number {
  const known = recipeIds.get(name);
  if (known !== undefined) return known;
  const id = recipeIds.size + 1;
  recipeIds.set(name, id);
  return id;
}

function candidateOf(candidate: CandidateSpec, snackFrom: MealSpec) {
  const from =
    typeof snackFrom === "string"
      ? null
      : { id: recipeIdOf(snackFrom.name), ...snackFrom };
  return {
    recipe: {
      id: recipeIdOf(candidate.name),
      name: candidate.name,
      kcal: candidate.kcal,
      proteinG: candidate.proteinG,
    },
    snackChange:
      candidate.snackTo === undefined || from === null
        ? null
        : {
            from,
            to: {
              id: recipeIdOf(candidate.snackTo),
              name: candidate.snackTo,
              kcal: 0,
              proteinG: 0,
            },
          },
    staysMissed: candidate.staysMissed ?? false,
  };
}

function mealOf(
  date: string,
  slot: Slot,
  spec: MealSpec,
  today: string,
  past: boolean,
  candidates: readonly ReturnType<typeof candidateOf>[] = [],
): MealView {
  const ratingLock = ratingLockFor(date, slot, spec, today);
  if (typeof spec === "string") {
    return {
      date,
      slot,
      rating: null,
      ratingLock,
      kind: spec,
      recipe: null,
      locked: past ? "past_week" : spec === "cheat" ? "cheat_cell" : null,
    };
  }
  const { rating = null, leftover = null, ...recipe } = spec;
  return {
    date,
    slot,
    rating,
    ratingLock,
    kind: "recipe",
    recipe: { id: recipeIdOf(recipe.name), ...recipe },
    leftover,
    locked: past ? "past_week" : null,
    swapCandidates: past ? [] : candidates,
    carbFat: NO_CARB_FAT,
  };
}

function dayOf(
  date: string,
  spec: DaySpec,
  today: string,
  past: boolean,
): DayView {
  const snack = spec.snack ?? DEFAULT_MEALS.snack;
  const meals = (["lunch", "snack", "dinner"] as const).map((slot) =>
    mealOf(
      date,
      slot,
      spec[slot] ?? DEFAULT_MEALS[slot],
      today,
      past,
      (spec.candidates?.[slot] ?? []).map((candidate) =>
        candidateOf(candidate, snack),
      ),
    ),
  );
  const totals = meals.reduce(
    (sum, meal) =>
      meal.kind === "recipe"
        ? {
            kcal: sum.kcal + meal.recipe.kcal,
            proteinG: sum.proteinG + meal.recipe.proteinG,
          }
        : sum,
    { kcal: 0, proteinG: 0 },
  );
  const hasOut = meals.some((meal) => meal.kind !== "recipe");
  return {
    date,
    weekday: weekdayOf(date),
    verdict: {
      ...totals,
      status: hasOut ? "excluded" : "met",
      reasons: [],
      ...spec.verdict,
    },
    meals,
    carbFat: spec.carbFat ?? NO_CARB_FAT,
  };
}

function periodOf(weekStart: string, today: string): WeekPeriod {
  if (addDays(weekStart, 6) < today) return "past";
  return weekStart > today ? "future" : "current";
}

function weeksBetween(weekStart: string, today: string): number {
  return Math.round(daysBetween(weekStartOf(today), weekStart) / 7);
}

export type WeekSpec = {
  status: PlanStatus;
  /** 일요일 초안이 싫어하는 재료를 빼지 못한 이유 (B2-15 9·10번). 없으면 null */
  dislikedNotExcluded?: "judge_failed" | "too_few_recipes" | null;
  /** 월요일부터 0~6 */
  days?: Partial<Record<number, DaySpec>>;
} | null;

/** 서버의 한 주 식단 응답 view. spec이 null이면 식단 없음. */
export function makeWeekPlanView(
  weekStart: string,
  today: string,
  spec: WeekSpec,
  standard = { dailyKcal: 1800, dailyProteinG: 165 },
  carbFatStandard = { dailyCarbG: 150, dailyFatG: 50 },
): WeekPlanView {
  const period = periodOf(weekStart, today);
  const header = {
    weekStart,
    today,
    period,
    weeksFromToday: weeksBetween(weekStart, today),
    standard,
    carbFatStandard,
  };
  if (spec === null) return { ...header, plan: null };
  return {
    ...header,
    plan: {
      status: spec.status,
      dislikedNotExcluded: spec.dislikedNotExcluded ?? null,
      days: weekDates(weekStart).map((date, index) =>
        dayOf(date, spec.days?.[index] ?? {}, today, period === "past"),
      ),
    },
  };
}
