/**
 * 대화로 새 재료 만들기 (v3 묶음 바 B3-64, C-10, design-v3 57장, docs/api-v3.md 14.3). 값·타입과 순수 함수만 둔다. 앱도 import type 한다.
 *
 * 줄 하나 = 쓰기 하나 (B2-18과 같은 원칙, 저장은 적용에서만):
 * - create_ingredient: 새 재료 하나를 만든다(이름·카테고리·단위 또는 분량 없음). 상시 재고가 아닌 재료로 생기고, 영양 값·묶음은 없다.
 *   쿠팡 검색어는 재료 이름이다(C-5, data/staples.ts createStapleIngredient와 같은 규칙).
 * - set_new_ingredient_staple / set_new_ingredient_query: 같은 목록의 새 재료 줄에 **기대는 줄**. 상시 재고 넣기·빼기와 쿠팡 검색어다.
 *   새 재료는 적용할 때 처음 생겨 번호를 미리 알 수 없으므로 재료를 이름(새 재료 줄의 name과 같은 글자)으로 가리킨다.
 *   목록에서는 줄의 dependsOnLineId가 그 새 재료 줄의 id다(앱은 이 값으로 "함께 빠지는 줄"을 그린다, design-v3 57.2).
 *
 * 앱이 요청 본문 features에 BUNDLE_BA_CHAT_FEATURE를 실었을 때만 이 줄이 나온다 (그 줄을 그릴 줄 모르는 빌드 8이 받지 않게, B3-64 5번).
 */
import {
  INGREDIENT_UNITS,
  type IngredientCategory,
  type IngredientUnit,
} from "./ingredient.ts";

/** 정해진 할 일 (적용이 받는다). */
export type IngredientChatAction =
  | {
      type: "create_ingredient";
      /** 앞뒤 공백을 뗀 이름 (40자까지, C-5와 같다). */
      name: string;
      category: IngredientCategory;
      /** null이면 분량 없음(단위 없는 재료). 사용자가 단위를 말했을 때만 값이 있다 (design-v3 57.0-4). */
      unit: IngredientUnit | null;
    }
  | {
      type: "set_new_ingredient_staple";
      /** 같은 목록 새 재료 줄의 name 그대로. */
      ingredientName: string;
      isStaple: boolean;
    }
  | {
      type: "set_new_ingredient_query";
      ingredientName: string;
      /** 앞뒤 공백을 뗀 검색어. */
      coupangQuery: string;
    };

export type IngredientChatActionType = IngredientChatAction["type"];

export const INGREDIENT_CHAT_ACTION_TYPES = [
  "create_ingredient",
  "set_new_ingredient_staple",
  "set_new_ingredient_query",
] as const satisfies readonly IngredientChatActionType[];

/** 새 재료 줄에 기대는 줄의 종류. */
export const NEW_INGREDIENT_DEPENDENT_TYPES = [
  "set_new_ingredient_staple",
  "set_new_ingredient_query",
] as const satisfies readonly IngredientChatActionType[];

/**
 * 도구가 만든 "하려는 일" (propose_create_ingredient). unit은 AI가 받은 말 그대로(목록 밖일 수 있다). 미리 보기 때 검사해
 * create_ingredient가 된다.
 */
export type IngredientChatRequest = {
  type: "new_ingredient";
  name: string;
  category: IngredientCategory;
  unit: string | null;
};

/**
 * 대화로 새 재료를 만드는 줄을 그릴 줄 아는 앱이 features에 싣는 값 (B3-64, 1월 빌드). 싣지 않은 요청(빌드 8)에는 새 재료 도구를
 * 주지 않아 그런 줄이 나오지 않는다.
 */
export const BUNDLE_BA_CHAT_FEATURE = "bundle_ba_chat";

/**
 * 할 일 단계의 거절.
 * - unsupported_unit: 단위가 g·ml·개·모·봉·스쿱·쪽 밖이다(예: 큰술). currentValues에 [{ field: "unit", value: 말한 단위 }].
 *   AI는 먼저 되묻는다(도구 설명). 되묻지 않고 그대로 두면 이 사유가 목록에 온다 (design-v3 57.3).
 * - ingredient_exists: 같은 이름(앞뒤 공백을 뗀 글자 그대로, C-5) 재료가 이미 있다. 새 재료 줄을 만들지 않는다.
 *   AI는 그 재료로 상시 재고 도구를 부른다. 그 밖의 줄이 하나라도 있으면 목록의 사유에서는 빠진다 (B3-64 2번).
 * - new_ingredient_missing: 기대는 줄인데 그 새 재료가 없다(새 재료 줄을 빼고 적용함, design-v3 57.5-5).
 */
export type IngredientChatRefusal =
  | "unsupported_unit"
  | "ingredient_exists"
  | "new_ingredient_missing";

/** 줄의 결과. 거절은 위 사유와 저장 함수의 사유(invalid_input, name_taken 등)다. */
export type IngredientChatOutcome =
  | {
      ok: true;
      ingredient: {
        name: string;
        category: IngredientCategory;
        unit: IngredientUnit | null;
      };
    }
  | {
      ok: false;
      reason: "unsupported_unit";
      currentValues: { field: string; value: string | null }[];
    }
  | {
      ok: false;
      reason: "invalid_input";
      errors: { field: "name"; code: "required" | "too_long" }[];
    }
  | {
      ok: false;
      reason: "ingredient_exists" | "new_ingredient_missing" | "name_taken";
    };

/** 새 재료 만들기·기대는 줄인가. */
export function isIngredientChatAction(action: {
  type: string;
}): action is IngredientChatAction {
  return (INGREDIENT_CHAT_ACTION_TYPES as readonly string[]).includes(
    action.type,
  );
}

/** 새 재료 줄에 기대는 줄인가. */
export function isNewIngredientDependent(action: {
  type: string;
}): action is Extract<
  IngredientChatAction,
  { type: (typeof NEW_INGREDIENT_DEPENDENT_TYPES)[number] }
> {
  return (NEW_INGREDIENT_DEPENDENT_TYPES as readonly string[]).includes(
    action.type,
  );
}

/**
 * 단위 글자를 목록의 단위로. null·빈 글자·"분량 없음"·"none"은 null(분량 없음), 목록 밖이면 undefined.
 * 로마자는 소문자로 본다(ML → ml).
 */
export function ingredientUnitOf(
  unit: string | null,
): IngredientUnit | null | undefined {
  const text = unit?.trim().toLowerCase() ?? "";
  if (text === "" || text === "none" || text === "분량 없음") return null;
  return INGREDIENT_UNITS.find((item) => item === text);
}
