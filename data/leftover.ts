import "server-only";

/**
 * 남은 끼니 고르기·옮기기 (v3 B3-26). 서버 전용이다. 규칙은 domain/leftover.ts에 있다.
 *
 * - getLeftoverTargets: 처음 끼니 칸에서 남은 끼니를 넣을 수 있는 칸 목록 (고르기 시트, design-v3 38.4).
 * - placeLeftover: 남은 끼니를 그 칸에 넣는다. 이미 다른 칸에 넣었으면 옮긴다(옛 칸은 규칙을 지키는 메뉴로 다시 채운다).
 *   고른 칸이 다른 두 끼 레시피의 처음 끼니면 그 레시피의 남은 끼니 칸도 다시 채운다 (B3-26 9번).
 * - 남은 끼니 칸을 교체·외식·스킵하면 보통 칸이 되고, 처음 끼니를 바꾸면 남은 끼니 칸이 다시 채워진다 (data/meal-change.ts).
 * - 확정한 주에서도 된다 (10번). 과거 주는 past_week. 이번 주 안의 지난 날은 된다 (5번, SPEC 3장).
 * - 쓰기 하나가 트랜잭션 하나이고 식단 쓰기 잠금을 잡는다 (data/meal-change.ts changeMeal).
 */
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import type { UserId } from "../domain/account.ts";
import { judgeWeekPlan } from "../domain/judge-week-plan.ts";
import {
  checkLeftoverTarget,
  findLeftoverCell,
  isFirstMeal,
  type LeftoverTargetsResult,
  listLeftoverTargets,
  type PlaceLeftoverResult,
  refillLeftoverCell,
  withItem,
} from "../domain/leftover.ts";
import type { MealRef, WeekPlan } from "../domain/plan.ts";
import type { LeftoverRefillView } from "../domain/plan-change.ts";
import { createRecipeLookup } from "../domain/recipe-lookup.ts";
import {
  toMealRecipeView,
  toSnackChangeView,
} from "../domain/week-plan-view.ts";
import {
  changeMeal,
  type Loaded,
  type MealChangeOverrides,
  readMealRef,
} from "./meal-change.ts";
import { writeChangedItems } from "./week-store.ts";

function readTarget(input: unknown): MealRef | null {
  if (typeof input !== "object" || input === null) return null;
  const { targetDate, targetSlot } = input as Record<string, unknown>;
  return readMealRef({ date: targetDate, slot: targetSlot });
}

function firstMealOf(
  loaded: Loaded,
  first: MealRef,
): { recipeId: number } | null {
  const { saved, recipes } = loaded;
  if (!isFirstMeal(saved.plan, first, recipes)) return null;
  const item = saved.plan.items.find(
    (other) => other.date === first.date && other.slot === first.slot,
  );
  return item?.kind === "recipe" ? { recipeId: item.recipeId } : null;
}

/** 남은 끼니를 넣을 수 있는 칸 목록. input은 처음 끼니 칸 { date, slot }이다. 아무것도 바꾸지 않는다. */
export async function getLeftoverTargets(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
  overrides: MealChangeOverrides = {},
): Promise<LeftoverTargetsResult> {
  const first = readMealRef(input);
  if (first === null) return { ok: false, reason: "invalid_input" };
  return changeMeal(userId, first, db, overrides, async (_tx, loaded) => {
    const source = firstMealOf(loaded, first);
    if (source === null) return { ok: false, reason: "not_two_meal" };
    const { saved, recipes } = loaded;
    const current = findLeftoverCell(saved.plan, first);
    return {
      ok: true,
      firstMeal: {
        ...first,
        recipe: toMealRecipeView(source.recipeId, createRecipeLookup(recipes)),
      },
      current:
        current === null ? null : { date: current.date, slot: current.slot },
      targets: listLeftoverTargets(saved.plan, first, recipes),
    };
  });
}

/**
 * 남은 끼니를 넣거나 옮긴다. input은 { date, slot, targetDate, targetSlot }이다 (date·slot은 처음 끼니 칸).
 * 거절이면 아무것도 바뀌지 않는다.
 */
export async function placeLeftover(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
  overrides: MealChangeOverrides = {},
): Promise<PlaceLeftoverResult> {
  const first = readMealRef(input);
  const target = readTarget(input);
  if (first === null || target === null) {
    return { ok: false, reason: "invalid_input" };
  }
  return changeMeal(userId, first, db, overrides, async (tx, loaded) => {
    const source = firstMealOf(loaded, first);
    if (source === null) return { ok: false, reason: "not_two_meal" };
    const { saved, recipes, standard, boundary } = loaded;
    const check = checkLeftoverTarget(saved.plan, first, target, recipes);
    if (!check.ok) return check;

    const findRecipe = createRecipeLookup(recipes);
    const verdictOf = (plan: WeekPlan) => {
      const day = judgeWeekPlan(plan, recipes, standard).find(
        (judged) => judged.date === target.date,
      );
      if (day === undefined)
        throw new Error(`식단에 없는 날짜: ${target.date}`);
      return day.verdict;
    };
    if (check.isCurrent) {
      return {
        ok: true,
        warnings: check.warnings,
        unchanged: true,
        replaced: null,
        verdict: verdictOf(saved.plan),
        refills: [],
      };
    }

    const targetItem = saved.plan.items.find(
      (item) => item.date === target.date && item.slot === target.slot,
    );
    if (targetItem?.kind !== "recipe") throw new Error("레시피 칸이어야 한다");
    // 다시 채울 칸: 옮기기의 옛 칸, 고른 칸이 다른 두 끼 레시피의 처음 끼니면 그 남은 끼니 칸
    const toRefill: MealRef[] = [];
    const old = findLeftoverCell(saved.plan, first);
    if (old !== null) toRefill.push({ date: old.date, slot: old.slot });
    if (check.warnings.includes("replaces_two_meal")) {
      const displaced = findLeftoverCell(saved.plan, target);
      if (displaced !== null) {
        toRefill.push({ date: displaced.date, slot: displaced.slot });
      }
    }

    let plan = withItem(saved.plan, {
      ...target,
      kind: "recipe",
      recipeId: source.recipeId,
      leftoverOf: first,
    });
    const refills: LeftoverRefillView[] = [];
    for (const cell of toRefill) {
      const next = refillLeftoverCell(plan, cell, {
        recipes,
        standard,
        boundary,
      });
      plan = next.plan;
      refills.push({
        ...next.refill.cell,
        recipe:
          next.refill.recipeId === null
            ? null
            : toMealRecipeView(next.refill.recipeId, findRecipe),
        snackChange: toSnackChangeView(next.refill.snackChange, findRecipe),
      });
    }
    await writeChangedItems(tx, userId, saved.planId, saved.plan, plan);
    return {
      ok: true,
      warnings: check.warnings,
      unchanged: false,
      replaced: toMealRecipeView(targetItem.recipeId, findRecipe),
      verdict: verdictOf(plan),
      refills,
    };
  });
}
