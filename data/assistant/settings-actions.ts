import "server-only";

/**
 * T1 설정·레시피 줄 (B2-29, docs/api-v2.md 10.12). 서버 전용이다.
 *
 * - runSettingsAction: 줄 하나 = 기존 쓰기 함수 하나 (saveSettings, saveCarbFatStandard, saveDislikedIngredients,
 *   setStapleIngredient, setIngredientCoupangQuery, updateRecipe, setRecipeActive). 미리 보기면 되돌리고 적용이면 커밋한다.
 * - resolveSettingsRequest: AI가 말한 이름과 바꿀 값을 지금 값과 합쳐 줄로 정한다. 지금 값과 같으면 already_set.
 * - loadSettingsState: 그 줄이 건드리는 값들. 확인 화면의 "지금 값 → 새 값"(fields)과 적용 기준(basis)에 쓴다.
 * - 사용자별 (v3 B3-10): userId는 요청의 주인이다. 이름으로 찾는 레시피·재료와 바꾸는 줄은 그 사람의 것뿐이다.
 */
import { asc, eq } from "drizzle-orm";
import type { Database } from "../../db/database.ts";
import { ingredients, recipes } from "../../db/schema.ts";
import type { UserId } from "../../domain/account.ts";
import type {
  AssistantActionOutcome,
  AssistantActionRequest,
} from "../../domain/assistant-action.ts";
import {
  matchByName,
  type RecipeEditInput,
  SETTINGS_ACTION_TYPES,
  type SettingsAction,
  type SettingsActionRequest,
} from "../../domain/assistant-settings-action.ts";
import { type Slot, slotsOfMeal } from "../../domain/recipe.ts";
import { setIngredientCoupangQuery } from "../ingredient-query.ts";
import {
  getRecipeEditView,
  setRecipeActive,
  updateRecipe,
} from "../recipes.ts";
import {
  getSettingsView,
  saveCarbFatStandard,
  saveDislikedIngredients,
  saveRatingReminders,
  saveSettings,
} from "../settings.ts";
import { setStapleIngredient } from "../staples.ts";

type Refused = Extract<AssistantActionOutcome, { ok: false }>;
export type ResolvedSettings =
  | { ok: true; action: SettingsAction }
  | { ok: false; outcome: Refused };

const SETTINGS_REQUEST_TYPES: readonly string[] = [
  "update_settings",
  "update_carb_fat_standard",
  "save_disliked_ingredients",
  "set_staple_by_name",
  "update_ingredient",
  "update_recipe_by_name",
  "set_recipe_active_by_name",
  "update_rating_reminders",
  ...SETTINGS_ACTION_TYPES,
];

export function isSettingsRequest(
  request: AssistantActionRequest,
): request is SettingsActionRequest | SettingsAction {
  return SETTINGS_REQUEST_TYPES.includes(request.type);
}

/** 줄을 기존 쓰기 함수로 돌린다. */
export async function runSettingsAction(
  tx: Database,
  userId: UserId,
  action: SettingsAction,
): Promise<AssistantActionOutcome> {
  switch (action.type) {
    case "save_settings":
      return saveSettings(
        userId,
        {
          dailyKcal: action.dailyKcal,
          dailyProteinG: action.dailyProteinG,
          cheatWeekday: action.cheatWeekday,
          cheatSlot: action.cheatSlot,
        },
        tx,
      );
    case "save_carb_fat_standard":
      return saveCarbFatStandard(
        userId,
        { dailyCarbG: action.dailyCarbG, dailyFatG: action.dailyFatG },
        tx,
      );
    case "save_disliked_ingredients":
      return saveDislikedIngredients(userId, { text: action.text }, tx);
    case "set_staple":
      return setStapleIngredient(
        userId,
        { ingredientId: action.ingredientId, isStaple: action.isStaple },
        tx,
      );
    case "set_ingredient_query":
      return setIngredientCoupangQuery(
        userId,
        {
          ingredientId: action.ingredientId,
          coupangQuery: action.coupangQuery,
        },
        tx,
      );
    case "update_recipe":
      return updateRecipe(
        userId,
        { recipeId: action.recipeId, ...action.input },
        tx,
      );
    case "set_recipe_active":
      return setRecipeActive(
        userId,
        { recipeId: action.recipeId, isActive: action.isActive },
        tx,
      );
    case "save_rating_reminders":
      return saveRatingReminders(userId, action.ratingReminders, tx);
  }
}

type Value = string | number | boolean | null;

async function loadIngredientRows(tx: Database, userId: UserId) {
  return tx
    .select({
      id: ingredients.id,
      name: ingredients.name,
      isStaple: ingredients.isStaple,
      coupangQuery: ingredients.coupangQuery,
    })
    .from(ingredients)
    .where(eq(ingredients.userId, userId))
    .orderBy(asc(ingredients.id));
}

/** 이름으로 찾을 레시피. meals는 쓰일 끼니 칸들, slot은 옛 끼니 하나(같은 이름 쌍을 가리는 데 쓴다, B3-23). */
async function loadRecipeRows(tx: Database, userId: UserId) {
  const rows = await tx
    .select({
      id: recipes.id,
      name: recipes.name,
      meal: recipes.meal,
      isActive: recipes.isActive,
    })
    .from(recipes)
    .where(eq(recipes.userId, userId))
    .orderBy(asc(recipes.id));
  return rows.map((row) => {
    const meals = slotsOfMeal(row.meal);
    return { ...row, meals, slot: meals[0] };
  });
}

/** 그 줄이 건드리는 값들 (항목 이름 → 값). 레시피·재료가 없으면 빈 값. */
export async function loadSettingsState(
  tx: Database,
  userId: UserId,
  action: SettingsAction,
): Promise<Record<string, Value>> {
  switch (action.type) {
    case "save_settings": {
      const view = await getSettingsView(userId, tx);
      return {
        dailyKcal: view.dailyKcal,
        dailyProteinG: view.dailyProteinG,
        cheatWeekday: view.cheatWeekday,
        cheatSlot: view.cheatSlot,
      };
    }
    case "save_carb_fat_standard": {
      const view = await getSettingsView(userId, tx);
      return { dailyCarbG: view.dailyCarbG, dailyFatG: view.dailyFatG };
    }
    case "save_disliked_ingredients":
      return {
        dislikedIngredients: (await getSettingsView(userId, tx))
          .dislikedIngredients,
      };
    case "set_staple": {
      const row = (await loadIngredientRows(tx, userId)).find(
        (item) => item.id === action.ingredientId,
      );
      return { isStaple: row?.isStaple ?? null };
    }
    case "set_ingredient_query": {
      const row = (await loadIngredientRows(tx, userId)).find(
        (item) => item.id === action.ingredientId,
      );
      return { coupangQuery: row?.coupangQuery ?? null };
    }
    case "update_recipe": {
      const view = await getRecipeEditView(userId, action.recipeId, tx);
      if (view === null) return { exists: false };
      const { recipe } = view;
      return {
        name: recipe.name,
        slot: recipe.slot,
        mainProtein: recipe.mainProtein,
        kcal: recipe.kcal,
        proteinG: recipe.proteinG,
        carbG: recipe.carbG,
        fatG: recipe.fatG,
        ingredients: JSON.stringify(recipe.lines),
      };
    }
    case "set_recipe_active": {
      const row = (await loadRecipeRows(tx, userId)).find(
        (item) => item.id === action.recipeId,
      );
      return { isActive: row?.isActive ?? null };
    }
    case "save_rating_reminders": {
      const { lunch, dinner } = (await getSettingsView(userId, tx))
        .ratingReminders;
      return {
        "lunch.enabled": lunch.enabled,
        "lunch.time": lunch.time,
        "dinner.enabled": dinner.enabled,
        "dinner.time": dinner.time,
      };
    }
  }
}

function refuse(outcome: Refused): ResolvedSettings {
  return { ok: false, outcome };
}

function sameState(
  before: Record<string, Value>,
  after: Record<string, Value>,
): boolean {
  return Object.keys(after).every((key) => before[key] === after[key]);
}

function findOne<
  Item extends { name: string; slot?: Slot; meals?: readonly Slot[] },
>(
  items: readonly Item[],
  name: string,
  slot: Slot | null,
): { ok: true; item: Item } | { ok: false; outcome: Refused } {
  // 끼니를 말했으면 그 끼니 칸에 쓰이는 레시피에서 찾는다 (점심·저녁 둘 다인 레시피는 점심에도 저녁에도, B3-23)
  const pool =
    slot === null
      ? items
      : items.filter((item) =>
          item.meals === undefined
            ? item.slot === slot
            : item.meals.includes(slot),
        );
  const matched = matchByName(pool, name);
  const first = matched[0];
  if (first === undefined) {
    return { ok: false, outcome: { ok: false, reason: "recipe_not_found" } };
  }
  if (matched.length > 1) {
    return {
      ok: false,
      outcome: {
        ok: false,
        reason: "recipe_ambiguous",
        candidates: matched.map((item) => ({
          name: item.name,
          slot: item.slot as Slot,
        })),
      },
    };
  }
  return { ok: true, item: first };
}

/** 하려는 일을 지금 값으로 합쳐 줄로 정한다. 지금 값과 같으면 already_set. */
export async function resolveSettingsRequest(
  tx: Database,
  userId: UserId,
  request: SettingsActionRequest | SettingsAction,
): Promise<ResolvedSettings> {
  let action: SettingsAction;
  switch (request.type) {
    case "update_settings": {
      const view = await getSettingsView(userId, tx);
      action = {
        type: "save_settings",
        dailyKcal: request.dailyKcal ?? view.dailyKcal,
        dailyProteinG: request.dailyProteinG ?? view.dailyProteinG,
        cheatWeekday: request.cheatWeekday ?? view.cheatWeekday,
        cheatSlot: request.cheatSlot ?? view.cheatSlot,
      };
      break;
    }
    case "update_carb_fat_standard": {
      const view = await getSettingsView(userId, tx);
      action = {
        type: "save_carb_fat_standard",
        dailyCarbG: request.dailyCarbG ?? view.dailyCarbG,
        dailyFatG: request.dailyFatG ?? view.dailyFatG,
      };
      break;
    }
    case "set_staple_by_name":
    case "update_ingredient": {
      if (request.type === "update_ingredient" && request.changesNutrition) {
        return refuse({ ok: false, reason: "ingredient_nutrition_locked" });
      }
      const matched = matchByName(
        await loadIngredientRows(tx, userId),
        request.ingredientName,
      );
      const found = matched[0];
      if (found === undefined || matched.length > 1) {
        return refuse({ ok: false, reason: "ingredient_not_found" });
      }
      if (request.type === "set_staple_by_name") {
        action = {
          type: "set_staple",
          ingredientId: found.id,
          isStaple: request.isStaple,
        };
        break;
      }
      const wanted =
        request.coupangQuery === null
          ? found.coupangQuery
          : request.coupangQuery.trim() === ""
            ? found.name
            : request.coupangQuery.trim();
      if (wanted === found.coupangQuery) {
        return refuse({
          ok: false,
          reason: "already_set",
          currentValues: [{ field: "coupangQuery", value: found.coupangQuery }],
        });
      }
      action = {
        type: "set_ingredient_query",
        ingredientId: found.id,
        coupangQuery: wanted,
      };
      break;
    }
    case "update_recipe_by_name": {
      const found = findOne(
        await loadRecipeRows(tx, userId),
        request.recipeName,
        request.slot,
      );
      if (!found.ok) return refuse(found.outcome);
      const view = await getRecipeEditView(userId, found.item.id, tx);
      if (view === null)
        return refuse({ ok: false, reason: "recipe_not_found" });
      const { recipe } = view;
      const { changes } = request;
      const input: RecipeEditInput = {
        name: changes.name ?? recipe.name,
        mainProtein: changes.mainProtein ?? recipe.mainProtein,
        slot: request.newSlot ?? recipe.slot,
        kcal: changes.kcal ?? recipe.kcal,
        proteinG: changes.proteinG ?? recipe.proteinG,
        carbG: changes.carbG ?? recipe.carbG,
        fatG: changes.fatG ?? recipe.fatG,
        ingredients: recipe.lines.map((line) => ({
          kind: "existing" as const,
          ingredientId: line.ingredientId,
          amount: line.amount,
        })),
      };
      action = { type: "update_recipe", recipeId: recipe.id, input };
      break;
    }
    case "set_recipe_active_by_name": {
      const found = findOne(
        await loadRecipeRows(tx, userId),
        request.recipeName,
        request.slot,
      );
      if (!found.ok) return refuse(found.outcome);
      action = {
        type: "set_recipe_active",
        recipeId: found.item.id,
        isActive: request.isActive,
      };
      break;
    }
    case "update_rating_reminders": {
      const { lunch, dinner } = (await getSettingsView(userId, tx))
        .ratingReminders;
      action = {
        type: "save_rating_reminders",
        ratingReminders: {
          lunch: {
            enabled: request.lunchEnabled ?? lunch.enabled,
            time: request.lunchTime ?? lunch.time,
          },
          dinner: {
            enabled: request.dinnerEnabled ?? dinner.enabled,
            time: request.dinnerTime ?? dinner.time,
          },
        },
      };
      break;
    }
    default:
      action = request;
  }
  // 바꾸는 값이 하나도 없으면(이미 그 값) 줄을 만들지 않는다 (B2-29 2번)
  const before = await loadSettingsState(tx, userId, action);
  const target = targetStateOf(action);
  if (target !== null && sameState(before, target)) {
    const asked = askedFields(request);
    const fields = Object.keys(target).filter(
      (field) => asked === null || asked.includes(field),
    );
    return refuse({
      ok: false,
      reason: "already_set",
      // 바꾸려던 항목과 지금 값 (화면 명세(v2) 18.1). 말한 항목을 알 수 없으면 그 줄의 항목 전부
      currentValues: (fields.length > 0 ? fields : Object.keys(target)).map(
        (field) => ({ field, value: before[field] ?? null }),
      ),
    });
  }
  return { ok: true, action };
}

/** 사용자가 바꾸라고 말한 항목 (null이 아닌 값). 줄의 항목이 곧 말한 항목이면 null. */
function askedFields(
  request: SettingsActionRequest | SettingsAction,
): string[] | null {
  const given = (entries: [string, unknown][]) =>
    entries.filter(([, value]) => value !== null).map(([field]) => field);
  switch (request.type) {
    case "update_settings":
      return given([
        ["dailyKcal", request.dailyKcal],
        ["dailyProteinG", request.dailyProteinG],
        ["cheatWeekday", request.cheatWeekday],
        ["cheatSlot", request.cheatSlot],
      ]);
    case "update_carb_fat_standard":
      return given([
        ["dailyCarbG", request.dailyCarbG],
        ["dailyFatG", request.dailyFatG],
      ]);
    case "update_rating_reminders":
      return given([
        ["lunch.enabled", request.lunchEnabled],
        ["lunch.time", request.lunchTime],
        ["dinner.enabled", request.dinnerEnabled],
        ["dinner.time", request.dinnerTime],
      ]);
    case "update_recipe_by_name":
      return given([
        ...Object.entries(request.changes),
        ["slot", request.newSlot],
      ]);
    default:
      return null;
  }
}

/** 줄이 저장하려는 값 (지금 값과 같은지 보려고). 검사·정규화가 들어가는 값은 함수의 결과로 비교한다. */
function targetStateOf(action: SettingsAction): Record<string, Value> | null {
  switch (action.type) {
    case "save_settings":
      return {
        dailyKcal: action.dailyKcal,
        dailyProteinG: action.dailyProteinG,
        cheatWeekday: action.cheatWeekday,
        cheatSlot: action.cheatSlot,
      };
    case "save_carb_fat_standard":
      return { dailyCarbG: action.dailyCarbG, dailyFatG: action.dailyFatG };
    case "save_disliked_ingredients":
      return { dislikedIngredients: action.text.trim() };
    case "set_staple":
      return { isStaple: action.isStaple };
    case "set_ingredient_query":
      return null;
    case "update_recipe":
      return {
        name: action.input.name,
        slot: action.input.slot,
        mainProtein: action.input.mainProtein,
        kcal: action.input.kcal,
        proteinG: action.input.proteinG,
        carbG: action.input.carbG,
        fatG: action.input.fatG,
      };
    case "set_recipe_active":
      return { isActive: action.isActive };
    case "save_rating_reminders": {
      const { lunch, dinner } = action.ratingReminders;
      return {
        "lunch.enabled": lunch.enabled,
        "lunch.time": lunch.time,
        "dinner.enabled": dinner.enabled,
        "dinner.time": dinner.time,
      };
    }
  }
}
