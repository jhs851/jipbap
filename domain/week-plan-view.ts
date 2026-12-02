/**
 * 식단 화면이 한 주를 그리는 데 필요한 값 (B-13 11·12번, B-14 8번, R1·R2).
 * data/week-plan.ts의 getWeekPlanView가 DB에서 재료를 모아 buildWeekPlanView로 만든다.
 * 화면은 이 값을 그리기만 한다. 합계, 판정, 교체 후보, 과거 주 여부를 화면에서 다시 계산하지 않는다.
 */
import type { CarbFatStandard } from "./carb-fat-standard.ts";
import {
  type CarbFatTotals,
  type RecipeCarbFat,
  sumCarbFat,
} from "./carb-fat-totals.ts";
import { weekDates, weekdayOf } from "./date.ts";
import { type DayVerdict, judgeDay } from "./day-verdict.ts";
import { findLeftoverCell, isFirstMeal, leftoverSourceOf } from "./leftover.ts";
import {
  type MealRating,
  type RatingLock,
  ratingLockOf,
  ratingOf,
  type StoredMealRating,
} from "./meal-rating.ts";
import type {
  MealRef,
  PlanItem,
  PlanItemKind,
  PlanStatus,
  WeekBoundary,
  WeekPlan,
} from "./plan.ts";
import type { MainProtein, PoolRecipe } from "./recipe.ts";
import { createRecipeLookup, type RecipeLookup } from "./recipe-lookup.ts";
import type { NutritionStandard, Weekday } from "./settings.ts";
import type { DislikedNotExcludedReason } from "./sunday-draft.ts";
import { findSwapCandidates, type SwapCandidate } from "./swap-candidates.ts";
import {
  type WeekPeriod,
  weekPeriodOf,
  weeksFromToday,
} from "./week-period.ts";

/** 칸에 든 레시피에서 화면이 쓰는 값. */
export type MealRecipeView = {
  id: number;
  name: string;
  kcal: number;
  proteinG: number;
  /**
   * 레시피 그림을 정할 값 (v3 B3-27, 화면 명세(v3) 39장): 점심·저녁 레시피는 주 단백질, 간식 레시피는 null(간식 그림).
   * 레시피를 고치면 다음 읽기부터 그 레시피가 든 모든 칸에 새 값이 온다 (칸은 레시피 id만 가리킨다).
   * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  mainProtein?: MainProtein | null;
  /**
   * 휴지통에 있는 레시피인가 (v3 B3-21, 화면 명세(v3) 36.5의 "휴지통" 알약). 교체 후보·간식 변화에는 늘 false다.
   * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  inTrash?: boolean /**
   * 두 끼 레시피인가 (v3 B3-25, 화면 명세(v3) 38.2의 "두 끼" 알약). kcal·proteinG는 한 끼 몫이다.
   * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */;
  twoMeals?: boolean;
};

/** 간식이 함께 바뀔 때 무엇에서 무엇으로 바뀌는지 (R7). */
export type SnackChangeView = {
  from: MealRecipeView;
  to: MealRecipeView;
};

/** 교체 후보 하나. 내용은 findSwapCandidates의 후보와 같고, 화면이 그릴 이름과 영양 값을 붙였다. */
export type SwapCandidateView = {
  recipe: MealRecipeView;
  /** 이 후보를 넣으면 간식도 함께 바뀌는 경우에만 들어 있다. */
  snackChange: SnackChangeView | null;
  /** 넣은 뒤에도 그 날이 기준 벗어남인지 (B-12 13번). */
  staysMissed: boolean;
};

/**
 * 그 칸을 바꿀 수 없는 이유. 바꿀 수 있으면 null이다.
 * 쓰기 함수가 같은 칸에 돌려줄 거절 사유와 같은 값이다 (plan-change.ts).
 */
export type MealLock = "past_week" | "cheat_cell";

/**
 * 칸의 평가 (v2 A3, B2-13). 웹 화면은 읽지 않는다.
 * - rating: 그 칸의 지금 레시피에 붙은 평가. 없으면 null
 * - ratingLock: 평가할 수 없는 이유 (domain/meal-rating.ts). 평가할 수 있으면 null
 */
type MealRatingView = {
  rating: MealRating | null;
  ratingLock: RatingLock | null;
};

export type LeftoverView =
  | { role: "first"; at: MealRef | null }
  | { role: "leftover"; of: MealRef };

export type MealView = MealRef & { locked: MealLock | null } & MealRatingView &
  (
    | {
        kind: "recipe";
        recipe: MealRecipeView;
        /** 교체 후보 (R2). 없으면 빈 배열이다. 과거 주에서는 구하지 않아 항상 빈 배열이다. */
        swapCandidates: readonly SwapCandidateView[];
        /** 그 레시피의 탄수·지방 (v2 A4, B2-11). 값 없음은 null, 추정치면 estimated. 웹 화면은 읽지 않는다. */
        carbFat: RecipeCarbFat;
        /**
         * 두 끼 레시피의 남은 끼니 (v3 B3-26, 화면 명세(v3) 38.3). 보통 칸은 null.
         * - first: 처음 끼니 칸. at은 남은 끼니 칸, 아직 넣지 않았으면 null ("남은 한 끼 있음 · 아직 넣지 않음").
         * - leftover: 남은 끼니 칸. of는 처음 끼니 칸 ("{수 12.9 점심}에 만든 것"). 재료는 장보기에 더하지 않는다.
         * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
         */
        leftover?: LeftoverView | null;
      }
    | { kind: Exclude<PlanItemKind, "recipe">; recipe: null }
  );

export type DayView = {
  date: string;
  weekday: Weekday;
  /** 하루 합계와 판정. 설정의 지금 기준으로 계산한 값이다 (Q11). */
  verdict: DayVerdict;
  /**
   * 하루 탄수·지방 합계 (v2 A4, B2-11). 레시피 칸만 더하고, 값 없는 레시피가 있으면 그 영양소는 null("값 없음", Q41).
   * 보여 주기만 한다. verdict(판정)에는 들어가지 않는다 (Q10). 웹 화면은 읽지 않는다.
   */
  carbFat: CarbFatTotals;
  /** 점심, 간식, 저녁 순서의 세 칸. */
  meals: readonly MealView[];
};

export type WeekPlanView = {
  /** 그 주의 월요일. */
  weekStart: string;
  /** 서버가 구한 오늘 (한국 날짜). */
  today: string;
  /** 과거 주 / 이번 주 / 미래 주. 과거 주는 보기 전용이다 (N1). */
  period: WeekPeriod;
  /** 오늘이 속한 주에서 몇 주 떨어져 있나. 이번 주 0, 다음 주 1, 지난주 -1. */
  weeksFromToday: number;
  /** 설정의 지금 하루 기준. */
  standard: NutritionStandard;
  /** 설정의 하루 탄수·지방 기준 (v2 A4, B2-10·11). 보여 주기만 한다. 웹 화면은 읽지 않는다. */
  carbFatStandard: CarbFatStandard;
  /** 그 주에 저장된 식단. 없으면 null이다 ("식단 없음"). */
  plan: {
    status: PlanStatus;
    /**
     * 일요일 초안이 싫어하는 재료를 빼지 못하고 만들어졌으면 그 이유 (B2-15 9·10번, D2-08 4번). 앱이 초안 화면에서 알린다.
     * judge_failed: 판정 실패(AI 오류·키 없음 등), too_few_recipes: 빼면 레시피가 모자라 빼지 않음. 알릴 것이 없으면 null.
     * 손으로 새로 짜면 null이 된다. 확정·교체·외식 표시는 바꾸지 않는다.
     */
    dislikedNotExcluded: DislikedNotExcludedReason | null;
    /** 월~일 7일. */
    days: readonly DayView[];
  } | null;
};

export type BuildWeekPlanViewInput = {
  weekStart: string;
  today: string;
  standard: NutritionStandard;
  /** 레시피 풀. 비활성 레시피도 넣는다. */
  recipes: readonly PoolRecipe[];
  boundary: WeekBoundary;
  /** 저장된 식단. 없으면 null. */
  saved: {
    status: PlanStatus;
    plan: WeekPlan;
    dislikedNotExcluded: DislikedNotExcludedReason | null;
  } | null;
  /** 탄수·지방 (v2 A4, B2-11): 설정의 하루 기준과 레시피 id별 값. 식단에 든 레시피가 모두 있어야 한다. */
  carbFat: {
    standard: CarbFatStandard;
    byRecipeId: ReadonlyMap<number, RecipeCarbFat>;
  };
  /** 그 식단에 저장된 평가 (v2 A3, B2-13). */
  ratings: readonly StoredMealRating[];
};

function toRecipeView(recipe: PoolRecipe): MealRecipeView {
  return {
    id: recipe.id,
    name: recipe.name,
    kcal: recipe.kcal,
    proteinG: recipe.proteinG,
    mainProtein: recipe.mainProtein,
    inTrash: recipe.inTrash === true,
    twoMeals: recipe.twoMeals === true,
  };
}

/** 후보의 레시피 id를 화면이 그릴 값으로 바꾼다. 쓰기 결과(plan-change.ts)도 같은 모양을 쓴다. */
export function toSnackChangeView(
  change: SwapCandidate["snackChange"],
  findRecipe: RecipeLookup,
): SnackChangeView | null {
  if (change === null) return null;
  return {
    from: toRecipeView(findRecipe(change.fromRecipeId)),
    to: toRecipeView(findRecipe(change.toRecipeId)),
  };
}

export function toMealRecipeView(
  recipeId: number,
  findRecipe: RecipeLookup,
): MealRecipeView {
  return toRecipeView(findRecipe(recipeId));
}

function toMealView(
  item: PlanItem,
  input: BuildWeekPlanViewInput & { saved: { plan: WeekPlan } },
  isPast: boolean,
  findRecipe: RecipeLookup,
): MealView {
  const ref: MealRef & MealRatingView = {
    date: item.date,
    slot: item.slot,
    rating: ratingOf(item, input.ratings),
    ratingLock: ratingLockOf(item, input.today),
  };
  if (item.kind === "cheat") {
    return {
      ...ref,
      kind: item.kind,
      recipe: null,
      locked: isPast ? "past_week" : "cheat_cell",
    };
  }
  const locked: MealLock | null = isPast ? "past_week" : null;
  if (item.kind !== "recipe") {
    return { ...ref, kind: item.kind, recipe: null, locked };
  }

  const found = isPast
    ? null
    : findSwapCandidates({
        plan: input.saved.plan,
        target: ref,
        recipes: input.recipes,
        standard: input.standard,
        boundary: input.boundary,
      });
  const candidates = found?.ok === true ? found.candidates : [];
  const carbFat = input.carbFat.byRecipeId.get(item.recipeId);
  if (carbFat === undefined) {
    throw new Error(`탄수·지방 값을 받지 못한 레시피다: id ${item.recipeId}`);
  }
  return {
    ...ref,
    kind: "recipe",
    recipe: toRecipeView(findRecipe(item.recipeId)),
    carbFat,
    locked,
    leftover: leftoverViewOf(input.saved.plan, item, input.recipes),
    swapCandidates: candidates.map((candidate) => ({
      recipe: toRecipeView(findRecipe(candidate.recipeId)),
      snackChange: toSnackChangeView(candidate.snackChange, findRecipe),
      staysMissed: candidate.staysMissed,
    })),
  };
}

function leftoverViewOf(
  plan: WeekPlan,
  item: PlanItem,
  recipes: readonly PoolRecipe[],
): LeftoverView | null {
  const source = leftoverSourceOf(item);
  if (source !== null) return { role: "leftover", of: source };
  if (!isFirstMeal(plan, item, recipes)) return null;
  const at = findLeftoverCell(plan, item);
  return {
    role: "first",
    at: at === null ? null : { date: at.date, slot: at.slot },
  };
}

function toDayView(
  date: string,
  meals: readonly MealView[],
  standard: NutritionStandard,
): DayView {
  return {
    date,
    weekday: weekdayOf(date),
    verdict: judgeDay(
      meals.map((meal) =>
        meal.kind === "recipe"
          ? { kind: meal.kind, recipe: meal.recipe }
          : { kind: meal.kind, recipe: null },
      ),
      standard,
    ),
    carbFat: sumCarbFat(
      meals.flatMap((meal) => (meal.kind === "recipe" ? [meal.carbFat] : [])),
    ),
    meals,
  };
}

export function buildWeekPlanView(input: BuildWeekPlanViewInput): WeekPlanView {
  const { weekStart, today, standard, recipes, saved } = input;
  const period = weekPeriodOf(weekStart, today);
  const header = {
    weekStart,
    today,
    period,
    weeksFromToday: weeksFromToday(weekStart, today),
    standard: {
      dailyKcal: standard.dailyKcal,
      dailyProteinG: standard.dailyProteinG,
    },
    carbFatStandard: {
      dailyCarbG: input.carbFat.standard.dailyCarbG,
      dailyFatG: input.carbFat.standard.dailyFatG,
    },
  };
  if (saved === null) return { ...header, plan: null };

  const findRecipe = createRecipeLookup(recipes);
  const withSaved = { ...input, saved };
  const days = weekDates(weekStart).map((date) =>
    toDayView(
      date,
      saved.plan.items
        .filter((item) => item.date === date)
        .map((item) =>
          toMealView(item, withSaved, period === "past", findRecipe),
        ),
      standard,
    ),
  );
  return {
    ...header,
    plan: {
      status: saved.status,
      dislikedNotExcluded: saved.dislikedNotExcluded,
      days,
    },
  };
}
