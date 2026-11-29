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
import type { PlanStatus } from "../../../../domain/plan.ts";
import type { Slot } from "../../../../domain/recipe.ts";
import type { WeekPeriod } from "../../../../domain/week-period.ts";
import type {
  DayView,
  MealView,
  WeekPlanView,
} from "../../../../domain/week-plan-view.ts";

type MealSpec =
  | { name: string; kcal: number; proteinG: number }
  | "cheat"
  | "eat_out"
  | "skip";

export type DaySpec = {
  lunch?: MealSpec;
  snack?: MealSpec;
  dinner?: MealSpec;
  verdict?: Partial<DayVerdict>;
};

const DEFAULT_MEALS: Record<Slot, MealSpec> = {
  lunch: { name: "소고기 안심 + 밥", kcal: 650, proteinG: 53 },
  snack: { name: "셰이크 2스쿱 + 바나나", kcal: 340, proteinG: 50 },
  dinner: { name: "돼지 목살 구이 + 밥", kcal: 695, proteinG: 58 },
};

/** 탄수·지방(A4, B2-10·11). F2-03 화면은 쓰지 않으므로 값 없음으로 둔다. */
const NO_CARB_FAT = { carbG: null, fatG: null, estimated: false } as const;

/** 평가(A3, B2-13). F2-03 화면은 쓰지 않으므로 평가 없음으로 둔다. */
const NO_RATING = { rating: null, ratingLock: null } as const;

let nextId = 1;

function mealOf(
  date: string,
  slot: Slot,
  spec: MealSpec,
  past: boolean,
): MealView {
  if (typeof spec === "string") {
    return {
      date,
      slot,
      ...NO_RATING,
      kind: spec,
      recipe: null,
      locked: past ? "past_week" : spec === "cheat" ? "cheat_cell" : null,
    };
  }
  nextId += 1;
  return {
    date,
    slot,
    ...NO_RATING,
    kind: "recipe",
    recipe: { id: nextId, ...spec },
    locked: past ? "past_week" : null,
    swapCandidates: [],
    carbFat: NO_CARB_FAT,
  };
}

function dayOf(date: string, spec: DaySpec, past: boolean): DayView {
  const meals = (["lunch", "snack", "dinner"] as const).map((slot) =>
    mealOf(date, slot, spec[slot] ?? DEFAULT_MEALS[slot], past),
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
    carbFat: NO_CARB_FAT,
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
  /** 월요일부터 0~6 */
  days?: Partial<Record<number, DaySpec>>;
} | null;

/** 서버의 한 주 식단 응답 view. spec이 null이면 식단 없음. */
export function makeWeekPlanView(
  weekStart: string,
  today: string,
  spec: WeekSpec,
  standard = { dailyKcal: 1800, dailyProteinG: 165 },
): WeekPlanView {
  const period = periodOf(weekStart, today);
  const header = {
    weekStart,
    today,
    period,
    weeksFromToday: weeksBetween(weekStart, today),
    standard,
    carbFatStandard: { dailyCarbG: 150, dailyFatG: 50 },
  };
  if (spec === null) return { ...header, plan: null };
  return {
    ...header,
    plan: {
      status: spec.status,
      days: weekDates(weekStart).map((date, index) =>
        dayOf(date, spec.days?.[index] ?? {}, period === "past"),
      ),
    },
  };
}
