/**
 * 남은 끼니 고르기 시트의 칸 목록 (design-v3 38.4). 시트는 서버를 기다리지 않고 이미 받은 주 식단으로 그린다.
 * 경고 글자는 날짜로 미리 그리고, 저장 응답의 경고가 기준이다 (38.11, api-v3 7.2).
 * 넣을 수 있는지와 경고의 규칙은 서버(domain/leftover.ts checkLeftoverTarget)와 같고, 순서도 서버의 warnings 순서다.
 */
import { addDays } from "../../../domain/date.ts";
import type { LeftoverWarning } from "../../../domain/leftover.ts";
import type { MealRef } from "../../../domain/plan.ts";
import type { MealView, WeekPlanView } from "../../../domain/week-plan-view.ts";

export type LeftoverTargetCell = MealRef & {
  meal: MealView;
} & (
    | {
        ok: true;
        warnings: LeftoverWarning[];
        /** 지금 이 처음 끼니의 남은 끼니 칸 (옮기기의 "지금 남은 끼니") */
        isCurrent: boolean;
        /** 다른 두 끼 메뉴의 처음 끼니면 그 남은 끼니 칸 (없으면 null) */
        otherLeftoverAt: MealRef | null;
      }
    | { ok: false }
  );

export type LeftoverTargetDay = { date: string; cells: LeftoverTargetCell[] };

const sameRef = (a: MealRef, b: MealRef) =>
  a.date === b.date && a.slot === b.slot;

function isAfter(target: MealRef, first: MealRef): boolean {
  return (
    target.date > first.date ||
    (target.date === first.date &&
      target.slot === "dinner" &&
      first.slot === "lunch")
  );
}

function cellOf(first: MealRef, meal: MealView): LeftoverTargetCell {
  if (meal.kind !== "recipe")
    return { date: meal.date, slot: meal.slot, meal, ok: false };
  const warnings: LeftoverWarning[] = [];
  if (meal.date === addDays(first.date, 1)) warnings.push("consecutive_days");
  if (meal.date === first.date) warnings.push("same_day");
  const role = meal.leftover ?? null;
  if (role?.role === "first") warnings.push("replaces_two_meal");
  return {
    date: meal.date,
    slot: meal.slot,
    meal,
    ok: true,
    warnings,
    isCurrent: role?.role === "leftover" && sameRef(role.of, first),
    otherLeftoverAt: role?.role === "first" ? role.at : null,
  };
}

/**
 * 처음 끼니가 있는 날부터 그 주 일요일까지, 처음 끼니보다 뒤의 점심·저녁 칸 (간식은 없다). 날마다 묶는다.
 * 처음 끼니가 저녁이면 그 날 묶음이 없다.
 */
export function leftoverTargetDays(
  view: WeekPlanView,
  first: MealRef,
): LeftoverTargetDay[] {
  if (view.plan === null) return [];
  return view.plan.days
    .map((day) => ({
      date: day.date,
      cells: day.meals
        .filter((meal) => meal.slot !== "snack" && isAfter(meal, first))
        .map((meal) => cellOf(first, meal)),
    }))
    .filter((day) => day.cells.length > 0);
}

/** 넣을 수 있는 칸이 없는 이유 (38.4). 있으면 null */
export function noTargetReason(
  days: readonly LeftoverTargetDay[],
): "last_meal" | "all_out" | null {
  if (days.length === 0) return "last_meal";
  return days.some((day) => day.cells.some((cell) => cell.ok))
    ? null
    : "all_out";
}
