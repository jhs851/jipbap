/**
 * 두 끼 레시피의 남은 끼니 (v3 B3-26, N2). DB도 화면도 모르는 순수 함수다.
 *
 * 낱말 (tickets-v3 "묶음 가 공통 용어"):
 * - 처음 끼니: 두 끼 레시피가 들어간 칸 (남은 끼니 칸이 아닌 것).
 * - 남은 끼니 칸: 사용자가 남은 한 끼를 넣은 칸. 메뉴는 처음 끼니와 같고(같은 레시피 id), plan item의 leftoverOf가 처음 끼니를 가리킨다.
 *   장보기에 재료를 더하지 않고, 하루 합계에는 한 끼 몫이 들어간다.
 * - 처음 끼니 하나에 남은 끼니 칸은 많아야 하나다.
 *
 * 넣을 수 있는 칸 (Q-T3-3 A, 292행): 처음 끼니보다 뒤의 점심·저녁 칸 가운데 치팅·외식·스킵이 아닌 칸. 같은 주 안(일요일 저녁까지).
 * 규칙 2·3·9는 적용하지 않고(289행 Q-V3-10 B) 다음 날이면 "이틀 연속", 같은 날이면 "같은 날" 경고만 준다.
 * 다른 두 끼 레시피의 처음 끼니에 넣으면 그 레시피의 남은 끼니도 사라진다는 경고("다른 두 끼 메뉴")를 준다.
 */
import { addDays, weekStartOf } from "./date.ts";
import type { DayVerdict } from "./day-verdict.ts";
import type { MealRef, PlanItem, WeekPlan } from "./plan.ts";
import type { LeftoverRefillView } from "./plan-change.ts";
import type { PoolRecipe, Slot } from "./recipe.ts";
import { createRecipeLookup } from "./recipe-lookup.ts";
import { chooseRefill } from "./refill-meal.ts";
import type {
  FindSwapCandidatesInput,
  SnackChange,
} from "./swap-candidates.ts";
import type { MealRecipeView } from "./week-plan-view.ts";

/** 처음 끼니로 쓸 수 없는 이유. */
export const LEFTOVER_SOURCE_REFUSALS = [
  /** 그 칸이 두 끼 레시피의 처음 끼니가 아니다 (레시피 칸이 아님, 두 끼 레시피가 아님, 남은 끼니 칸임). */
  "not_two_meal",
] as const;

/** 그 칸에 남은 끼니를 넣을 수 없는 이유 (B3-26 4번). */
export const LEFTOVER_TARGET_REFUSALS = [
  /** 처음 끼니 자신이거나 그보다 앞 칸 */
  "not_after_first_meal",
  /** 간식 칸 */
  "not_lunch_dinner",
  /** 치팅·외식·스킵 칸 */
  "not_recipe_cell",
  /** 처음 끼니와 다른 주 (다음 주 식단이 있어도) */
  "other_week",
] as const;
export type LeftoverTargetRefusal = (typeof LEFTOVER_TARGET_REFUSALS)[number];

/** 넣을 수 있는 칸의 경고 (막지 않는다, 289행). */
export const LEFTOVER_WARNINGS = [
  /** 처음 끼니의 다음 날 칸 */
  "consecutive_days",
  /** 처음 끼니와 같은 날 칸 */
  "same_day",
  /** 다른 두 끼 레시피의 처음 끼니 칸: 그 레시피의 남은 끼니도 사라진다 */
  "replaces_two_meal",
] as const;
export type LeftoverWarning = (typeof LEFTOVER_WARNINGS)[number];

export type LeftoverTargetCheck =
  | {
      ok: true;
      warnings: LeftoverWarning[];
      /** 그 칸이 지금 이 처음 끼니의 남은 끼니 칸이다 (옮길 것이 없다). */
      isCurrent: boolean;
    }
  | { ok: false; reason: LeftoverTargetRefusal };

const sameRef = (a: MealRef, b: MealRef) =>
  a.date === b.date && a.slot === b.slot;

/** 하루 안 순서: 점심 → 저녁. 간식은 남은 끼니를 넣지 않으므로 순서에 쓰지 않는다. */
const MEAL_ORDER: Record<Slot, number> = { lunch: 0, snack: 1, dinner: 2 };

function isAfter(target: MealRef, first: MealRef): boolean {
  return (
    target.date > first.date ||
    (target.date === first.date &&
      MEAL_ORDER[target.slot] > MEAL_ORDER[first.slot])
  );
}

function itemAt(plan: WeekPlan, ref: MealRef): PlanItem | undefined {
  return plan.items.find((item) => sameRef(item, ref));
}

/** 그 칸이 남은 끼니 칸이면 처음 끼니, 아니면 null. */
export function leftoverSourceOf(item: PlanItem): MealRef | null {
  return item.kind === "recipe" ? (item.leftoverOf ?? null) : null;
}

/** 처음 끼니의 남은 끼니 칸. 아직 넣지 않았으면 null. */
export function findLeftoverCell(
  plan: WeekPlan,
  first: MealRef,
): PlanItem | null {
  return (
    plan.items.find((item) => {
      const source = leftoverSourceOf(item);
      return source !== null && sameRef(source, first);
    }) ?? null
  );
}

/** 그 칸이 두 끼 레시피의 처음 끼니인가. */
export function isFirstMeal(
  plan: WeekPlan,
  ref: MealRef,
  recipes: readonly PoolRecipe[],
): boolean {
  const item = itemAt(plan, ref);
  if (item?.kind !== "recipe" || leftoverSourceOf(item) !== null) return false;
  return createRecipeLookup(recipes)(item.recipeId).twoMeals === true;
}

/**
 * 처음 끼니(first)의 남은 끼니를 target 칸에 넣을 수 있는지와 경고. first가 처음 끼니인지는 넘긴 쪽이 isFirstMeal로 먼저 본다.
 */
export function checkLeftoverTarget(
  plan: WeekPlan,
  first: MealRef,
  target: MealRef,
  recipes: readonly PoolRecipe[],
): LeftoverTargetCheck {
  if (weekStartOf(target.date) !== weekStartOf(first.date)) {
    return { ok: false, reason: "other_week" };
  }
  if (target.slot === "snack") return { ok: false, reason: "not_lunch_dinner" };
  if (!isAfter(target, first)) {
    return { ok: false, reason: "not_after_first_meal" };
  }
  const item = itemAt(plan, target);
  if (item === undefined) {
    throw new Error(`식단에 없는 칸이다: ${target.date} ${target.slot}`);
  }
  if (item.kind !== "recipe") return { ok: false, reason: "not_recipe_cell" };

  const warnings: LeftoverWarning[] = [];
  if (target.date === addDays(first.date, 1)) warnings.push("consecutive_days");
  if (target.date === first.date) warnings.push("same_day");
  if (isFirstMeal(plan, target, recipes)) warnings.push("replaces_two_meal");
  const source = leftoverSourceOf(item);
  return {
    ok: true,
    warnings,
    isCurrent: source !== null && sameRef(source, first),
  };
}

export type LeftoverTarget = MealRef & LeftoverTargetCheck;

/**
 * 고르기 시트에 보일 칸 (design-v3 38.4): 처음 끼니가 있는 날부터 그 주 일요일까지의 점심·저녁 칸 가운데 처음 끼니보다 뒤의 칸.
 * 넣을 수 없는 칸(치팅·외식·스킵)도 이유와 함께 들어 있다. 날짜순, 같은 날은 점심 → 저녁.
 */
export function listLeftoverTargets(
  plan: WeekPlan,
  first: MealRef,
  recipes: readonly PoolRecipe[],
): LeftoverTarget[] {
  return plan.items
    .filter((item) => item.slot !== "snack" && isAfter(item, first))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || MEAL_ORDER[a.slot] - MEAL_ORDER[b.slot],
    )
    .map((item) => ({
      date: item.date,
      slot: item.slot,
      ...checkLeftoverTarget(plan, first, item, recipes),
    }));
}

/** 식단의 칸 하나를 바꾼 새 식단. */
export function withItem(plan: WeekPlan, item: PlanItem): WeekPlan {
  return {
    ...plan,
    items: plan.items.map((other) => (sameRef(other, item) ? item : other)),
  };
}

export type LeftoverRefill = {
  cell: MealRef;
  /** 새로 넣은 레시피. 규칙 2·3을 지키는 레시피가 없어 못 채웠으면 null (그 칸은 원래 레시피의 보통 칸으로 남는다). */
  recipeId: number | null;
  snackChange: SnackChange | null;
};

/**
 * 남은 끼니 칸이었던 칸(cell)을 규칙을 지키는 메뉴로 채운다 (B3-26 6·8·9번, 팀 기본값: 외식 해제 때와 같은 채우기, 규칙 7).
 * 그 칸을 외식으로 본 식단에 refill-meal.ts의 chooseRefill을 그대로 쓴다. 바뀐 식단과 무엇을 넣었는지를 돌려준다.
 * 넣을 레시피가 없으면(아주 드묾) 남은 끼니 표시만 지우고 레시피는 그대로 둔다 (보통 칸이 되어 재료가 장보기에 더해진다).
 */
export function refillLeftoverCell(
  plan: WeekPlan,
  cell: MealRef,
  input: Omit<FindSwapCandidatesInput, "plan" | "target">,
): { plan: WeekPlan; refill: LeftoverRefill } {
  const item = itemAt(plan, cell);
  if (item?.kind !== "recipe") {
    throw new Error(`레시피 칸이 아니다: ${cell.date} ${cell.slot}`);
  }
  const ref = { date: cell.date, slot: cell.slot };
  const chosen = chooseRefill({
    ...input,
    plan: withItem(plan, { ...ref, kind: "eat_out", recipeId: null }),
    target: ref,
  });
  const candidate = chosen.ok ? chosen.candidate : null;
  if (candidate === null) {
    return {
      plan: withItem(plan, { ...ref, kind: "recipe", recipeId: item.recipeId }),
      refill: { cell: ref, recipeId: null, snackChange: null },
    };
  }
  let next = withItem(plan, {
    ...ref,
    kind: "recipe",
    recipeId: candidate.recipeId,
  });
  if (candidate.snackChange !== null) {
    next = withItem(next, {
      date: cell.date,
      slot: "snack",
      kind: "recipe",
      recipeId: candidate.snackChange.toRecipeId,
    });
  }
  return {
    plan: next,
    refill: {
      cell: ref,
      recipeId: candidate.recipeId,
      snackChange: candidate.snackChange,
    },
  };
}

type Refused<Reason extends string> = { ok: false; reason: Reason };

/** 처음 끼니 쪽의 거절 사유. */
type SourceRefusal = "invalid_input" | "past_week" | "no_plan" | "not_two_meal";

/** 남은 끼니 고르기 목록 (GET /api/meals/{date}/{slot}/leftover). */
export type LeftoverTargetsResult =
  | {
      ok: true;
      /** 처음 끼니 칸과 그 레시피 (한 끼 몫 영양). */
      firstMeal: MealRef & { recipe: MealRecipeView };
      /** 지금 남은 끼니 칸. 아직 넣지 않았으면 null. */
      current: MealRef | null;
      /**
       * 처음 끼니 뒤의 그 주 점심·저녁 칸 (날짜순, 점심 → 저녁). 넣을 수 없는 칸(치팅·외식·스킵)도 reason과 함께 들어 있다.
       * 넣을 수 있는 칸(ok)이 하나도 없으면 "넣을 수 있는 칸이 없습니다" (design-v3 38.4, B3-26 14번).
       */
      targets: LeftoverTarget[];
    }
  | Refused<SourceRefusal>;

/** 남은 끼니 넣기·옮기기 (PUT /api/meals/{date}/{slot}/leftover). */
export type PlaceLeftoverResult =
  | {
      ok: true;
      /** 고른 칸의 경고 (막지 않았다, 289행). */
      warnings: LeftoverWarning[];
      /** 이미 그 칸이 남은 끼니 칸이었다 (아무것도 바뀌지 않았다). */
      unchanged: boolean;
      /** 넣은 칸의 원래 메뉴 (빠진 메뉴). 바뀌지 않았으면 null. */
      replaced: MealRecipeView | null;
      /** 넣은 뒤 그 날의 합계와 판정. */
      verdict: DayVerdict;
      /**
       * 다시 채운 칸: 옮기기의 옛 칸, 고른 칸이 다른 두 끼 레시피의 처음 끼니였으면 그 남은 끼니 칸 (B3-26 6·9번).
       */
      refills: LeftoverRefillView[];
    }
  | Refused<SourceRefusal | LeftoverTargetRefusal>;
