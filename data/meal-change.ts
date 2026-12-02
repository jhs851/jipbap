import "server-only";

/**
 * 끼니 하나를 바꿔 저장한다 (B-14): 교체, 외식·스킵 표시, 해제. 서버 전용이다.
 *
 * - 함수 하나가 사용자 동작 하나이고 DB 트랜잭션 하나다 (R7). 간식이 함께 바뀌는 교체도 둘 다 저장되거나 둘 다 안 된다.
 * - 화면이 보낸 값을 믿지 않는다. 저장하기 직전에 지금 DB의 식단으로 후보를 다시 구해 검사한다.
 * - 확정된 주도 바꿀 수 있고 확정 상태는 그대로다 (Q6). 과거 주는 거절한다 (N1). 이번 주의 지난 날은 바꿀 수 있다.
 * - 첫 인자는 요청의 주인이다 (v3 B3-09). 칸은 그 사람의 식단에서만 찾는다. 다른 사람의 식단만 있는 날짜는
 *   식단이 없는 날과 같은 no_plan이다 (있다는 사실도 알리지 않는다).
 */
import { getDb } from "../db/client.ts";
import type { Database } from "../db/database.ts";
import type { UserId } from "../domain/account.ts";
import { isDateString, weekStartOf } from "../domain/date.ts";
import { judgeWeekPlan } from "../domain/judge-week-plan.ts";
import {
  findLeftoverCell,
  isFirstMeal,
  refillLeftoverCell,
} from "../domain/leftover.ts";
import type { MealRef, WeekBoundary, WeekPlan } from "../domain/plan.ts";
import type {
  LeftoverRefillView,
  ReleaseMealOutResult,
  SaveMealOutResult,
  SaveMealSwapResult,
} from "../domain/plan-change.ts";
import { type PoolRecipe, SLOTS, type Slot } from "../domain/recipe.ts";
import { createRecipeLookup } from "../domain/recipe-lookup.ts";
import { chooseRefill } from "../domain/refill-meal.ts";
import type { NutritionStandard } from "../domain/settings.ts";
import {
  findSwapCandidates,
  type SwapCandidate,
} from "../domain/swap-candidates.ts";
import { weekPeriodOf } from "../domain/week-period.ts";
import {
  toMealRecipeView,
  toSnackChangeView,
} from "../domain/week-plan-view.ts";
import { getSettings } from "./settings.ts";
import { getToday } from "./today.ts";
import {
  loadRecipePool,
  loadSavedWeek,
  loadWeekBoundary,
  lockPlanWrites,
  type SavedWeek,
  setMealOut,
  setMealRecipe,
  writeChangedItems,
} from "./week-store.ts";

/** 테스트에서만 넘기는 값. */
export type MealChangeOverrides = {
  /** 오늘 (YYYY-MM-DD). 생략하면 서버의 오늘이다. */
  today?: string;
};

export function readMealRef(input: unknown): MealRef | null {
  if (typeof input !== "object" || input === null) return null;
  const { date, slot } = input as Record<string, unknown>;
  if (!isDateString(date)) return null;
  if (!SLOTS.includes(slot as Slot)) return null;
  return { date, slot: slot as Slot };
}

export type Loaded = {
  saved: SavedWeek;
  recipes: PoolRecipe[];
  standard: NutritionStandard;
  boundary: WeekBoundary;
};

/**
 * 칸 하나를 바꾸는 동작의 공통 순서: 과거 주인지 보고, 잠그고, 지금 식단을 읽는다.
 * change가 돌려준 값이 그대로 결과다. change가 예외를 던지면 트랜잭션 전체가 취소된다.
 */
export async function changeMeal<Result>(
  userId: UserId,
  target: MealRef,
  db: Database,
  overrides: MealChangeOverrides,
  change: (tx: Database, loaded: Loaded) => Promise<Result>,
): Promise<Result | { ok: false; reason: "past_week" | "no_plan" }> {
  const weekStart = weekStartOf(target.date);
  const today = overrides.today ?? (await getToday());
  if (weekPeriodOf(weekStart, today) === "past") {
    return { ok: false, reason: "past_week" };
  }

  return db.transaction(async (tx) => {
    await lockPlanWrites(tx, userId);
    const saved = await loadSavedWeek(tx, userId, weekStart);
    if (saved === null) return { ok: false, reason: "no_plan" };
    return change(tx, {
      saved,
      recipes: await loadRecipePool(tx, userId),
      standard: await getSettings(userId, tx),
      boundary: await loadWeekBoundary(tx, userId, weekStart),
    });
  });
}

function kindOf(plan: WeekPlan, target: MealRef) {
  const item = plan.items.find(
    (other) => other.date === target.date && other.slot === target.slot,
  );
  if (item === undefined) {
    throw new Error(`식단에 없는 칸이다: ${target.date} ${target.slot}`);
  }
  return item.kind;
}

/** 후보를 저장한다. 간식이 함께 바뀌는 후보면 간식 칸도 같은 트랜잭션에서 바꾼다. */
async function applyCandidate(
  tx: Database,
  userId: UserId,
  planId: number,
  target: MealRef,
  candidate: SwapCandidate,
): Promise<void> {
  await setMealRecipe(tx, userId, planId, target, candidate.recipeId);
  if (candidate.snackChange !== null) {
    await setMealRecipe(
      tx,
      userId,
      planId,
      { date: target.date, slot: "snack" },
      candidate.snackChange.toRecipeId,
    );
  }
}

/**
 * 끼니 교체. input은 { date, slot, recipeId }다. recipeId는 그 칸의 교체 후보 가운데 하나여야 한다.
 * 간식이 함께 바뀌는 후보면 간식도 바뀌고, 결과에 무엇에서 무엇으로 바뀌었는지가 들어 있다.
 */
export async function saveMealSwap(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
  overrides: MealChangeOverrides = {},
): Promise<SaveMealSwapResult> {
  const target = readMealRef(input);
  const recipeId = (input as { recipeId?: unknown } | null)?.recipeId;
  if (target === null || !Number.isInteger(recipeId)) {
    return { ok: false, reason: "invalid_input" };
  }

  return changeMeal(userId, target, db, overrides, async (tx, loaded) => {
    const { saved, recipes, standard, boundary } = loaded;
    const kind = kindOf(saved.plan, target);
    if (kind === "eat_out" || kind === "skip") {
      return { ok: false, reason: "not_recipe_cell" };
    }
    const found = findSwapCandidates({
      plan: saved.plan,
      target,
      recipes,
      standard,
      boundary,
    });
    if (!found.ok) return found;
    const candidate = found.candidates.find(
      (other) => other.recipeId === recipeId,
    );
    if (candidate === undefined)
      return { ok: false, reason: "not_a_candidate" };

    const lost = lostLeftoverOf(saved.plan, target, recipes);
    await applyCandidate(tx, userId, saved.planId, target, candidate);
    return {
      ok: true,
      snackChange: toSnackChangeView(
        candidate.snackChange,
        createRecipeLookup(recipes),
      ),
      ...(await refillLostLeftover(tx, userId, loaded, lost)),
    };
  });
}

/** target이 남은 끼니 칸이 있는 처음 끼니면 그 남은 끼니 칸 (바꾸면 사라진다, B3-26 8번). */
function lostLeftoverOf(
  plan: WeekPlan,
  target: MealRef,
  recipes: readonly PoolRecipe[],
): MealRef | null {
  if (!isFirstMeal(plan, target, recipes)) return null;
  const cell = findLeftoverCell(plan, target);
  return cell === null ? null : { date: cell.date, slot: cell.slot };
}

/**
 * 처음 끼니를 바꾼 뒤 그 남은 끼니 칸을 규칙을 지키는 메뉴로 다시 채운다 (B3-26 8번). 같은 트랜잭션 안에서 바뀐 식단을 다시 읽는다.
 * 결과에 펼쳐 넣을 값: 다시 채웠을 때만 leftoverRefill이 있다 (없으면 결과 모양이 B3-26 전과 같다).
 */
async function refillLostLeftover(
  tx: Database,
  userId: UserId,
  loaded: Loaded,
  lost: MealRef | null,
): Promise<{ leftoverRefill?: LeftoverRefillView }> {
  if (lost === null) return {};
  const { saved, recipes, standard, boundary } = loaded;
  const after = await loadSavedWeek(tx, userId, saved.plan.weekStart);
  if (after === null) throw new Error("식단이 사라졌다");
  const { plan, refill } = refillLeftoverCell(after.plan, lost, {
    recipes,
    standard,
    boundary,
  });
  await writeChangedItems(tx, userId, saved.planId, after.plan, plan);
  const findRecipe = createRecipeLookup(recipes);
  return {
    leftoverRefill: {
      ...refill.cell,
      recipe:
        refill.recipeId === null
          ? null
          : toMealRecipeView(refill.recipeId, findRecipe),
      snackChange: toSnackChangeView(refill.snackChange, findRecipe),
    },
  };
}

/**
 * 외식·스킵 표시. input은 { date, slot, kind }이고 kind는 "eat_out" 또는 "skip"이다.
 * 그 칸만 비우고 다른 20칸은 건드리지 않는다. 치팅 칸은 거절한다.
 */
export async function saveMealOut(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
  overrides: MealChangeOverrides = {},
): Promise<SaveMealOutResult> {
  const target = readMealRef(input);
  const kind = (input as { kind?: unknown } | null)?.kind;
  if (target === null || (kind !== "eat_out" && kind !== "skip")) {
    return { ok: false, reason: "invalid_input" };
  }

  return changeMeal(userId, target, db, overrides, async (tx, loaded) => {
    const { saved, recipes } = loaded;
    if (kindOf(saved.plan, target) === "cheat") {
      return { ok: false, reason: "cheat_cell" };
    }
    const lost = lostLeftoverOf(saved.plan, target, recipes);
    await setMealOut(tx, saved.planId, target, kind);
    return {
      ok: true,
      ...(await refillLostLeftover(tx, userId, loaded, lost)),
    };
  });
}

/**
 * 외식·스킵 해제. input은 { date, slot }이다. 규칙 2·3을 지키는 레시피 가운데 그 날을 기준에 가장 가깝게
 * 만드는 것이 자동으로 들어간다 (Q8, Q5 변경). 그런 레시피가 없으면 거절하고 칸은 그대로다.
 */
export async function releaseMealOut(
  userId: UserId,
  input: unknown,
  db: Database = getDb(),
  overrides: MealChangeOverrides = {},
): Promise<ReleaseMealOutResult> {
  const target = readMealRef(input);
  if (target === null) return { ok: false, reason: "invalid_input" };

  return changeMeal(userId, target, db, overrides, async (tx, loaded) => {
    const { saved, recipes, standard, boundary } = loaded;
    if (kindOf(saved.plan, target) === "recipe") {
      return { ok: false, reason: "not_marked_out" };
    }
    const chosen = chooseRefill({
      plan: saved.plan,
      target,
      recipes,
      standard,
      boundary,
    });
    if (!chosen.ok) return chosen;
    const { candidate } = chosen;
    if (candidate === null) return { ok: false, reason: "no_recipe_fits" };

    await applyCandidate(tx, userId, saved.planId, target, candidate);

    const after = await loadSavedWeek(tx, userId, saved.plan.weekStart);
    const day = judgeWeekPlan(
      after?.plan ?? saved.plan,
      recipes,
      standard,
    ).find((judged) => judged.date === target.date);
    if (day === undefined) throw new Error(`식단에 없는 날짜: ${target.date}`);
    const findRecipe = createRecipeLookup(recipes);
    return {
      ok: true,
      recipe: toMealRecipeView(candidate.recipeId, findRecipe),
      snackChange: toSnackChangeView(candidate.snackChange, findRecipe),
      verdict: day.verdict,
    };
  });
}
