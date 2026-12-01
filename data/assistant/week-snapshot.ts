import "server-only";

/**
 * T1 미리 보기가 비교할 한 주의 상태를 읽는다 (B2-18, domain/assistant-action.ts의 WeekSnapshot). 서버 전용이다.
 * 바깥 트랜잭션(tx) 안에서 부른다. 쓰지 않는다.
 */
import type { Database } from "../../db/database.ts";
import type { UserId } from "../../domain/account.ts";
import type {
  CellState,
  ShoppingNeed,
  WeekSnapshot,
} from "../../domain/assistant-action.ts";
import { judgeWeekPlan } from "../../domain/judge-week-plan.ts";
import { ratingOf } from "../../domain/meal-rating.ts";
import { createRecipeLookup } from "../../domain/recipe-lookup.ts";
import { buildShoppingList } from "../../domain/shopping-list.ts";
import { toMealRecipeView } from "../../domain/week-plan-view.ts";
import { loadMealRatings } from "../meal-rating.ts";
import { getRememberedMeals } from "../remembered-meals.ts";
import { getSettings } from "../settings.ts";
import {
  loadCheckedIngredientIds,
  loadRecipeIngredients,
  loadShoppingIngredients,
} from "../shopping-list.ts";
import { loadRecipePool, loadSavedWeek } from "../week-store.ts";

export async function loadWeekSnapshot(
  tx: Database,
  userId: UserId,
  weekStart: string,
): Promise<WeekSnapshot> {
  const saved = await loadSavedWeek(tx, userId, weekStart);
  const remembered = (await getRememberedMeals(userId, weekStart, tx)).map(
    ({ date, slot, kind }) => ({ date, slot, kind }),
  );
  if (saved === null) {
    return {
      weekStart,
      status: null,
      cells: [],
      days: [],
      needs: [],
      checked: [],
      ratings: [],
      remembered,
    };
  }
  const recipes = await loadRecipePool(tx, userId);
  const findRecipe = createRecipeLookup(recipes);
  const ingredients = await loadShoppingIngredients(tx, userId);

  const cells: CellState[] = saved.plan.items.map((item) => ({
    date: item.date,
    slot: item.slot,
    kind: item.kind,
    recipe:
      item.kind === "recipe"
        ? toMealRecipeView(item.recipeId, findRecipe)
        : null,
  }));
  const days = judgeWeekPlan(
    saved.plan,
    recipes,
    await getSettings(userId, tx),
  );

  // 초안이어도 "확정하면 이 목록"을 비교한다 (확인 화면의 장보기 변화)
  const built = buildShoppingList({
    saved: { status: "confirmed", plan: saved.plan },
    ingredients,
    recipeIngredients: await loadRecipeIngredients(tx, userId),
  });
  const needs: ShoppingNeed[] = built.ok
    ? built.list.categories.flatMap((group) =>
        group.items.flatMap((item) =>
          item.kind === "quantity"
            ? [
                {
                  ingredientId: item.ingredientId,
                  name: item.name,
                  unit: item.unit,
                  amount: item.neededAmount,
                },
              ]
            : [],
        ),
      )
    : [];

  const nameOf = new Map(ingredients.map((row) => [row.id, row.name]));
  const checked = (await loadCheckedIngredientIds(tx, saved.planId)).map(
    (ingredientId) => ({
      ingredientId,
      name: nameOf.get(ingredientId) ?? "",
    }),
  );

  const stored = await loadMealRatings(tx, saved.planId);
  const ratings = saved.plan.items.flatMap((item) => {
    const rating = ratingOf(item, stored);
    return rating === null
      ? []
      : [{ date: item.date, slot: item.slot, rating }];
  });

  return {
    weekStart,
    status: saved.status,
    cells,
    days,
    needs,
    checked,
    ratings,
    remembered,
  };
}
