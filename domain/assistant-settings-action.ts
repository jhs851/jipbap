/**
 * T1 대화로 설정 바꾸기·레시피 수정·비활성화 (B2-29, docs/api-v2.md 10.12). 값·타입과 순수 함수만 둔다.
 *
 * 줄 하나 = 기존 쓰기 함수 하나 (B2-18과 같은 원칙, 저장은 적용에서만):
 * - save_settings → saveSettings (v1 네 항목: 칼로리·단백질 기준, 치팅 요일·끼니)
 * - save_carb_fat_standard → saveCarbFatStandard (탄수·지방 기준)
 * - save_disliked_ingredients → saveDislikedIngredients (싫어하는 재료 문장 전문)
 * - set_staple → setStapleIngredient (상시 재고)
 * - set_ingredient_query → setIngredientCoupangQuery (재료의 쿠팡 검색어, SPEC 6장-3)
 * - update_recipe → updateRecipe (레시피 수정. 재료 줄은 지금 그대로)
 * - set_recipe_active → setRecipeActive (비활성화·다시 활성화)
 * - save_rating_reminders → saveRatingReminders (평가 요청 알림의 켜짐·시각, B2-29 4번, B2-35)
 *
 * AI는 이름(레시피·재료)과 바꿀 값만 말하고, 서버가 미리 보기 때 이름을 찾고 지금 값과 합친다 (SettingsActionRequest).
 */
import type { SaveCarbFatStandardResult } from "./carb-fat-standard.ts";
import type { SaveDislikedIngredientsResult } from "./disliked-ingredients.ts";
import type {
  RatingReminders,
  SaveRatingRemindersResult,
} from "./rating-reminder.ts";
import type { MainProtein, Slot } from "./recipe.ts";
import type {
  SetRecipeActiveResult,
  UpdateRecipeResult,
} from "./recipe-input.ts";
import type { Weekday } from "./settings.ts";
import type { SaveSettingsResult } from "./settings-input.ts";
import type { SetStapleIngredientResult } from "./staple-settings.ts";

/** 레시피 수정 줄이 싣는 폼 값 (지금 값에 바꿀 값을 합친 전체). 재료 줄은 지금 그대로다. */
export type RecipeEditInput = {
  name: string;
  mainProtein: MainProtein | null;
  /** 슬롯을 바꾸라고 했을 때만 그 값(updateRecipe가 slot_locked로 거절한다, B2-07 3번). 아니면 지금 슬롯. */
  slot: Slot;
  kcal: number;
  proteinG: number;
  carbG: number | null;
  fatG: number | null;
  ingredients: {
    kind: "existing";
    ingredientId: number;
    amount: number | null;
  }[];
};

/** 정해진 할 일 (적용이 받는다). 숫자 값은 사용자가 말한 그대로이고, 범위 검사는 기존 함수가 한다. */
export type SettingsAction =
  | {
      type: "save_settings";
      dailyKcal: number;
      dailyProteinG: number;
      cheatWeekday: Weekday;
      cheatSlot: Slot;
    }
  | { type: "save_carb_fat_standard"; dailyCarbG: number; dailyFatG: number }
  | { type: "save_disliked_ingredients"; text: string }
  | { type: "set_staple"; ingredientId: number; isStaple: boolean }
  | { type: "set_ingredient_query"; ingredientId: number; coupangQuery: string }
  | { type: "update_recipe"; recipeId: number; input: RecipeEditInput }
  | { type: "set_recipe_active"; recipeId: number; isActive: boolean }
  | { type: "save_rating_reminders"; ratingReminders: RatingReminders };

export type SettingsActionType = SettingsAction["type"];

export const SETTINGS_ACTION_TYPES = [
  "save_settings",
  "save_carb_fat_standard",
  "save_disliked_ingredients",
  "set_staple",
  "set_ingredient_query",
  "update_recipe",
  "set_recipe_active",
  "save_rating_reminders",
] as const satisfies readonly SettingsActionType[];

/** 레시피 수정에서 바꿀 값. null은 그대로. */
export type RecipeChanges = {
  name: string | null;
  mainProtein: MainProtein | null;
  kcal: number | null;
  proteinG: number | null;
  carbG: number | null;
  fatG: number | null;
};

/**
 * 도구가 만든 "하려는 일". 미리 보기 때 지금 값과 합치고 이름을 찾아 SettingsAction이 된다.
 * - update_settings·update_carb_fat_standard: null은 그대로. 합친 값이 지금 값과 같으면 already_set.
 * - *_by_name: 이름(공백·대소문자 무시)으로 찾는다. 하나도 없으면 recipe_not_found·ingredient_not_found,
 *   여럿이면 recipe_ambiguous(맞는 이름 목록과 함께). slot을 주면 그 끼니에서만 찾는다.
 * - update_rating_reminders: null은 그대로. 시각은 "HH:MM"(24시간제) 그대로이고 범위·30분 단위 검사는 saveRatingReminders가 한다.
 * - update_ingredient의 changesNutrition이 참이면 ingredient_nutrition_locked (기존 재료의 영양 값은 고칠 수 없음, Q58 B).
 */
export type SettingsActionRequest =
  | {
      type: "update_settings";
      dailyKcal: number | null;
      dailyProteinG: number | null;
      cheatWeekday: Weekday | null;
      cheatSlot: Slot | null;
    }
  | {
      type: "update_carb_fat_standard";
      dailyCarbG: number | null;
      dailyFatG: number | null;
    }
  | { type: "save_disliked_ingredients"; text: string }
  | { type: "set_staple_by_name"; ingredientName: string; isStaple: boolean }
  | {
      type: "update_ingredient";
      ingredientName: string;
      coupangQuery: string | null;
      changesNutrition: boolean;
    }
  | {
      type: "update_recipe_by_name";
      recipeName: string;
      slot: Slot | null;
      newSlot: Slot | null;
      changes: RecipeChanges;
    }
  | {
      type: "set_recipe_active_by_name";
      recipeName: string;
      slot: Slot | null;
      isActive: boolean;
    }
  | {
      type: "update_rating_reminders";
      lunchEnabled: boolean | null;
      lunchTime: string | null;
      dinnerEnabled: boolean | null;
      dinnerTime: string | null;
    };

/**
 * 할 일 단계의 거절 (기존 함수의 사유 밖).
 * - already_set: 지금 값과 같다 ("칼로리 1,800으로"인데 이미 1,800, B2-29 2번)
 * - recipe_not_found / recipe_ambiguous: 이름에 맞는 레시피가 없음 / 여럿 (B2-29 7번, 목록은 candidates)
 * - ingredient_not_found: 이름에 맞는 재료가 없음
 * - ingredient_nutrition_locked: 기존 재료의 영양 값은 고칠 수 없음 (B2-29 8번, Q58 B)
 */
export type SettingsActionRefusal =
  | "already_set"
  | "recipe_not_found"
  | "ingredient_not_found"
  | "ingredient_nutrition_locked";

export type SetIngredientQueryResult =
  | { ok: true; coupangQuery: string }
  | { ok: false; reason: "invalid_input" | "unknown_ingredient" };

export type SettingsActionOutcome =
  | SaveSettingsResult
  | SaveCarbFatStandardResult
  | SaveDislikedIngredientsResult
  | SetStapleIngredientResult
  | SetIngredientQueryResult
  | UpdateRecipeResult
  | SetRecipeActiveResult
  | SaveRatingRemindersResult
  | { ok: false; reason: Exclude<SettingsActionRefusal, "already_set"> }
  | { ok: false; reason: "already_set"; currentValues: CurrentValue[] }
  | { ok: false; reason: "recipe_ambiguous"; candidates: RecipeCandidate[] };

/**
 * already_set의 바꾸려던 항목과 지금 값 (화면 명세(v2) 18.1 "{하루 칼로리 기준}은 이미 {1,800 kcal}입니다.").
 * field는 줄의 fields(FieldChange)와 같은 이름이다 (dailyKcal, lunch.time, isActive 등).
 */
export type CurrentValue = {
  field: string;
  value: string | number | boolean | null;
};

/** 이름이 여럿에 맞을 때의 후보 (끼니가 달라도 이름이 같을 수 있어 끼니를 함께 싣는다). */
export type RecipeCandidate = { name: string; slot: Slot };

/** 이름 맞추기: 공백을 빼고 소문자로. */
export function normalizeEntityName(name: string): string {
  return name.replace(/\s+/g, "").toLowerCase();
}

/**
 * 이름으로 찾기. 같은 이름(공백·대소문자 무시)이 있으면 그것들만, 없으면 이름에 그 말이 든 것들.
 * 끼니가 달라도 이름이 같으면 여럿이다 (예: 점심·저녁의 돼지 목살 구이 + 밥).
 */
export function matchByName<Item extends { name: string }>(
  items: readonly Item[],
  query: string,
): Item[] {
  const key = normalizeEntityName(query);
  if (key === "") return [];
  const exact = items.filter((item) => normalizeEntityName(item.name) === key);
  if (exact.length > 0) return exact;
  return items.filter((item) => normalizeEntityName(item.name).includes(key));
}

/** 바뀌는 값 하나 (확인 화면의 "지금 값 → 새 값"). */
export type FieldChange = {
  field: string;
  before: string | number | boolean | null;
  after: string | number | boolean | null;
};

/** 두 상태(같은 키)의 바뀐 값들. 키 순서대로. */
export function diffFields(
  before: Readonly<Record<string, FieldChange["before"]>>,
  after: Readonly<Record<string, FieldChange["after"]>>,
): FieldChange[] {
  return Object.keys(after)
    .filter((field) => before[field] !== after[field])
    .map((field) => ({
      field,
      before: before[field] ?? null,
      after: after[field] ?? null,
    }));
}
