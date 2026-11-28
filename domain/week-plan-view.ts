/**
 * 식단 화면이 한 주를 그리는 데 필요한 값 (B-13 11·12번, B-14 8번, R1·R2).
 * data/week-plan.ts의 getWeekPlanView가 DB에서 재료를 모아 buildWeekPlanView로 만든다.
 * 화면은 이 값을 그리기만 한다. 합계, 판정, 교체 후보, 과거 주 여부를 화면에서 다시 계산하지 않는다.
 */
import { weekDates, weekdayOf } from "./date.ts";
import { type DayVerdict, judgeDay } from "./day-verdict.ts";
import type {
  MealRef,
  PlanItem,
  PlanItemKind,
  PlanStatus,
  WeekBoundary,
  WeekPlan,
} from "./plan.ts";
import type { PoolRecipe } from "./recipe.ts";
import { createRecipeLookup, type RecipeLookup } from "./recipe-lookup.ts";
import type { NutritionStandard, Weekday } from "./settings.ts";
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

export type MealView = MealRef & { locked: MealLock | null } & (
    | {
        kind: "recipe";
        recipe: MealRecipeView;
        /** 교체 후보 (R2). 없으면 빈 배열이다. 과거 주에서는 구하지 않아 항상 빈 배열이다. */
        swapCandidates: readonly SwapCandidateView[];
      }
    | { kind: Exclude<PlanItemKind, "recipe">; recipe: null }
  );

export type DayView = {
  date: string;
  weekday: Weekday;
  /** 하루 합계와 판정. 설정의 지금 기준으로 계산한 값이다 (Q11). */
  verdict: DayVerdict;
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
  /** 그 주에 저장된 식단. 없으면 null이다 ("식단 없음"). */
  plan: {
    status: PlanStatus;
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
  saved: { status: PlanStatus; plan: WeekPlan } | null;
};

function toRecipeView(recipe: PoolRecipe): MealRecipeView {
  return {
    id: recipe.id,
    name: recipe.name,
    kcal: recipe.kcal,
    proteinG: recipe.proteinG,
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
  const ref: MealRef = { date: item.date, slot: item.slot };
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
  return {
    ...ref,
    kind: "recipe",
    recipe: toRecipeView(findRecipe(item.recipeId)),
    locked,
    swapCandidates: candidates.map((candidate) => ({
      recipe: toRecipeView(findRecipe(candidate.recipeId)),
      snackChange: toSnackChangeView(candidate.snackChange, findRecipe),
      staysMissed: candidate.staysMissed,
    })),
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
  return { ...header, plan: { status: saved.status, days } };
}
