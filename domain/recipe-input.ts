/**
 * 레시피 추가·수정의 입력 검증 (B-18 2·6·9·12번, L2). 서버(data/recipes.ts)가 저장 전에 이 함수로 검사한다.
 * 순수 함수라 화면에서 미리 검사하는 데 써도 된다. 저장 여부는 서버가 정한다.
 *
 * - 폼에서 온 값은 글자일 수 있으므로 숫자 항목은 숫자와 "숫자 모양의 글자"를 둘 다 받는다 (설정 저장과 같다).
 * - 오류는 문구가 아니라 코드다 (R4). 화면은 코드로 docs/design.md 4.4의 문구를 고른다.
 * - 재료 줄의 오류에는 몇 번째 줄인지(0부터 센 배열 번호)가 함께 온다.
 * - 분량 없이 저장할 수 있는 재료는 단위가 없는 재료(기본 품목 5개: 김치, 다진마늘, 고추장, 올리브유, 소금·후추와
 *   사용자가 만든 분량 없는 재료, v3 B3-29)뿐이다. 양파처럼 나중에 상시 재고가 된 재료도 단위가 있으므로 분량을 받는다 (2026-11-29 결정).
 * - 새 재료 줄의 단위 "분량 없음"(NO_AMOUNT_UNIT, v3 B3-29)은 단위 없는 재료를 만든다. 분량을 보내면 not_allowed로 거절하고,
 *   영양 값은 받지 않고 버린다(분량 없는 재료는 영양 계산에 쓰이지 않는다). 새 재료 이름은 40자까지다(too_long).
 * - 싫어하는 재료는 막지 않는다 (S3).
 */
import {
  INGREDIENT_CATEGORIES,
  INGREDIENT_NAME_MAX_LENGTH,
  INGREDIENT_UNITS,
  type IngredientCategory,
  type IngredientUnit,
  NO_AMOUNT_UNIT,
} from "./ingredient.ts";
import {
  type IngredientNutrition,
  NUTRITION_FIELDS,
  NUTRITION_LIMITS,
  NUTRITION_SOURCE_MAX_LENGTH,
  type NutritionField,
} from "./ingredient-nutrition.ts";
import type { TargetRangeWarning } from "./meal-target-range.ts";
import {
  MAIN_PROTEINS,
  type MainProtein,
  type RecipeMeal,
  SLOTS,
  type Slot,
  servesSlot,
  slotsOfMeal,
} from "./recipe.ts";

/** 레시피 이름의 최대 글자 수 (docs/design.md 4.3). */
export const RECIPE_NAME_MAX_LENGTH = 40;

/**
 * 만드는 법(조리 순서·메모, B-5)의 최대 글자 수 (앞뒤 공백을 뗀 뒤, 이모지 하나가 1자). 화면 명세(v2) 22.2의 가정 2,000자를 be가 확정.
 * 한 끼 레시피의 순서·메모로 넉넉하고(만개의레시피 한 페이지의 순서가 보통 1,000자 안쪽), 대화 입력 상한 4,000자의 절반이다.
 */
export const RECIPE_STEPS_MAX_LENGTH = 2_000;

/** DB integer 컬럼의 최댓값. 칼로리·단백질이 이보다 크면 DB에 넣을 수 없다. */
const INTEGER_MAX = 2_147_483_647;

/** 분량의 최댓값과 소수 자리 수. recipe_ingredients.amount가 numeric(8,2)다. */
const AMOUNT_MAX = 999_999.99;
const AMOUNT_DECIMALS = 2;

/**
 * 오류 코드. 화면은 이 코드로 docs/design.md 4.4의 문구를 고른다. 표에 없는 조합은 "이 항목을 확인해 주세요."다.
 * - required: 비어 있음 (고르지 않음 포함)
 * - not_text: 글자가 아님 (화면이 보낸 값이면 나오지 않는다)
 * - too_long: 너무 김 (레시피 이름 40자)
 * - not_integer: 숫자가 아니거나 정수가 아님 (칼로리, 단백질, 탄수화물, 지방)
 * - not_number: 숫자가 아님 (분량)
 * - too_precise: 소수 셋째 자리 이상이 있음 (분량은 소수 둘째 자리까지)
 * - out_of_range: 범위 밖. 칼로리는 1 이상, 단백질·탄수화물·지방은 0 이상, 분량은 0보다 큼
 * - invalid_choice: 고를 수 없는 값 (슬롯, 주 단백질, 카테고리, 단위)
 * - not_allowed: 이 경우에는 값을 넣을 수 없음 (간식의 주 단백질, 분량을 정하지 않는 재료의 분량)
 * - duplicate: 같은 재료가 앞 줄에 이미 있음 (기존 재료는 같은 재료, 새 재료는 같은 이름)
 * - name_taken: 새 재료의 이름이 기존 재료와 같음
 * - unknown_ingredient: 그런 재료가 없음
 * - snack_mixed: 끼니에 간식과 점심·저녁을 함께 골랐음 (v3 B3-23)
 */
export const RECIPE_ERROR_CODES = [
  "required",
  "not_text",
  "too_long",
  "not_integer",
  "not_number",
  "too_precise",
  "out_of_range",
  "invalid_choice",
  "not_allowed",
  "duplicate",
  "name_taken",
  "unknown_ingredient",
  "snack_mixed",
] as const;
export type RecipeErrorCode = (typeof RECIPE_ERROR_CODES)[number];

/** 레시피 자체의 항목. ingredients는 재료가 0개일 때의 오류 자리다 (재료 묶음 제목 아래). */
export type RecipeField =
  | "slot"
  | "name"
  | "mainProtein"
  | "kcal"
  | "proteinG"
  | "ingredients";

/**
 * 재료 줄 하나의 항목.
 * - ingredient: 기존 재료 선택 칸
 * - amount: 분량
 * - coupangQuery: 쿠팡 검색어 (기존 재료의 고치기, 새 재료)
 * - newName, category, unit: 새 재료 만들기의 입력 칸
 */
export type RecipeLineField =
  | "ingredient"
  | "amount"
  | "coupangQuery"
  | "newName"
  | "category"
  | "unit";

export type RecipeFieldError = { field: RecipeField; code: RecipeErrorCode };

/**
 * v2 A4 탄수화물·지방 칸 (B2-10). v1 RecipeField와 따로 둔다: v1 웹 레시피 폼은 RecipeField마다 문구 표를 두고
 * 이 칸을 보내지 않으므로, 이 칸의 오류는 별도 목록(carbFatErrors)으로 온다.
 */
export type CarbFatField = "carbG" | "fatG";

export type CarbFatFieldError = { field: CarbFatField; code: RecipeErrorCode };

/**
 * 만드는 법 칸의 오류 (B-5). v1 RecipeField와 따로 둔다 (carbFatErrors와 같은 이유: 웹·앱 폼의 RecipeField 문구 표).
 * code는 too_long(2,000자 넘음), not_text(글자가 아님)뿐이다.
 */
export type StepsFieldError = { field: "steps"; code: RecipeErrorCode };

/**
 * 끼니 고르기 칸의 오류 (v3 B3-23). v1 RecipeField와 따로 둔다 (carbFatErrors와 같은 이유: 앱 폼의 RecipeField 문구 표).
 * meals를 보낸 요청에서만 나온다. 옛 slot을 보낸 요청(옛 앱 빌드)의 오류는 지금처럼 errors의 slot이다.
 * code: required(끼니가 비었음), invalid_choice(점심·저녁·간식이 아닌 값, 배열이 아님), snack_mixed(간식과 점심·저녁을 함께).
 */
export type MealsFieldError = {
  /** meals: 끼니 고르기. twoMeals: 두 끼 분량 (v3 B3-25, 간식에 켜면 not_allowed, 참/거짓이 아니면 invalid_choice). */
  field: "meals" | "twoMeals";
  code: RecipeErrorCode;
};

/**
 * 새 재료 줄의 영양 칸 오류 (v2 1-D, B2-26). v1 RecipeLineField와 따로 둔다 (carbFatErrors와 같은 이유: 웹 폼의 문구 표).
 * field: kcal·proteinG·carbG·fatG 또는 출처 nutritionSource.
 */
export type RecipeLineNutritionError = {
  line: number;
  field: NutritionField | "nutritionSource";
  code: RecipeErrorCode;
};

export type RecipeLineError = {
  /** 재료 줄의 번호. 보낸 ingredients 배열의 번호 그대로다 (0부터). */
  line: number;
  field: RecipeLineField;
  code: RecipeErrorCode;
};

/**
 * 레시피 폼이 보내는 값 (addRecipe, updateRecipe의 입력). 폼의 값 그대로 넘겨도 된다.
 * 숫자 항목은 숫자나 숫자 모양의 글자, 비어 있으면 빈 글자나 null.
 */
export type RecipeFormInput = {
  /**
   * 쓰일 끼니 (v3 B3-23). 점심만 ["lunch"], 저녁만 ["dinner"], 둘 다 ["lunch", "dinner"], 간식 ["snack"].
   * 순서·겹침은 보지 않는다. 비었거나 간식과 점심·저녁을 섞으면 mealsErrors로 거절한다.
   * 수정에서 생략하면 지금 끼니 그대로다. 수정에서 간식 ↔ 점심·저녁으로 바꾸면 slot_locked로 거절한다 (v1 L2).
   */
  meals?: readonly string[] | null;
  /**
   * 옛 끼니 하나 (v1·v2 앱 빌드). meals가 없을 때만 읽는다. 추가에서는 그 끼니만인 레시피가 된다.
   * 수정에서는 지금 끼니에 그 끼니 칸이 들어 있으면(둘 다인 레시피에 "lunch" 등) 지금 끼니 그대로이고, 아니면 slot_locked다.
   */
  slot?: string | null;
  /**
   * 두 끼 레시피 (v3 B3-25). 켜면 재료·분량·영양 값은 두 끼 몫으로 넣는다 (한 끼 몫은 서버가 반으로 낸다).
   * 점심·저녁 레시피에만 켤 수 있다 (간식이면 mealsErrors의 twoMeals not_allowed). 생략하면 추가에서는 꺼짐, 수정에서는 지금 값 그대로.
   */
  twoMeals?: boolean | null;
  name: string;
  /** 간식이면 null이나 빈 글자. */
  mainProtein: string | null;
  kcal: string | number | null;
  proteinG: string | number | null;
  /**
   * 탄수화물·지방 g (v2 A4, B2-10). 0 이상의 정수. 비우면(null, 빈 글자) "값 없음"이다 (0과 다르다).
   * **생략하면 수정에서는 지금 값 그대로, 추가에서는 값 없음이다.** v1 웹 레시피 폼은 이 두 항목을 보내지 않으므로
   * 웹에서 칼로리만 고쳐도 탄수·지방이 지워지지 않는다 (B2-10 2번).
   */
  carbG?: string | number | null;
  fatG?: string | number | null;
  /**
   * 만드는 법 (B-5, 조리 순서·메모). 줄 바꿈을 지킨다. 비우면(null, 빈 글자, 공백뿐) 없음.
   * **생략하면 수정에서는 지금 값 그대로, 추가에서는 없음이다** (탄수·지방과 같다. 웹 폼은 보내지 않는다).
   */
  steps?: string | null;
  ingredients: readonly RecipeLineInput[];
};

/** 재료 줄 하나. 기존 재료를 골랐거나(existing), 새 재료를 만든다(new). */
export type RecipeLineInput =
  | {
      kind: "existing";
      /** 고르지 않았으면 null. 선택 칸의 글자 값("12")도 받는다. */
      ingredientId: number | string | null;
      /** 분량을 정하지 않는 재료면 null이나 빈 글자로 둔다. */
      amount: string | number | null;
      /**
       * 재료로 계산(parseNutritionEstimateInput)에서만 읽는다 (v3 묶음 바 B3-72 6번): 폼을 연 때 분량 빈 줄이던 줄이면 true.
       * 그 줄의 분량이 비어 있으면 오류 없이 계산에서 빼고 noAmountIngredients·blankAmountIngredients(B3-73)에 넣는다. 레시피 저장은 이 값을 보지 않는다 (★14).
       */
      amountBlank?: boolean;
      /**
       * 그 재료의 쿠팡 검색어를 고칠 때만 넣는다. 생략하거나 null이면 지금 검색어 그대로다.
       * 빈 글자면 재료 이름이 검색어가 된다 (Q10). 이 재료를 쓰는 모든 레시피의 장보기 링크에 적용된다.
       */
      coupangQuery?: string | null;
    }
  | {
      kind: "new";
      name: string;
      category: string | null;
      /** 단위. 분량 없는 재료를 만들려면 "none"(NO_AMOUNT_UNIT, v3 B3-29)이고 그때 amount는 비운다. */
      unit: string | null;
      /** 비우면 재료 이름이 검색어가 된다 (Q10). */
      coupangQuery: string | null;
      amount: string | number | null;
      /**
       * 재료로 계산(parseNutritionEstimateInput)에서만 읽는다 (v3 묶음 바 B3-73 3번): 단위가 있는 새 재료인데 분량이 빈 채 온
       * AI 초안 줄이면 true. 기존 재료 줄의 amountBlank와 같다. 레시피 저장은 이 값을 보지 않는다 (비우면 required).
       */
      amountBlank?: boolean;
      /**
       * 새 재료의 기준 분량당 영양 (v2 1-D, B2-26). g 재료는 100 g당, 그 밖은 1단위당. 네 값을 다 넣거나 다 비운다.
       * 생략하거나 null이면 값 없음. 기존 재료 줄에는 이 항목이 없다: 기존 재료의 영양 값은 앱에서 바꾸지 않는다 (Q58 B).
       */
      nutrition?: {
        kcal: string | number | null;
        proteinG: string | number | null;
        carbG: string | number | null;
        fatG: string | number | null;
      } | null;
      /** 영양 값의 출처 글 (예: "직접 입력"). 비워도 된다. 영양 값이 없으면 저장하지 않는다. */
      nutritionSource?: string | null;
    };

/** 검증에 쓰는 기존 재료. data/가 DB에서 읽어 넘긴다 (화면의 RecipeFormIngredient도 이 모양을 포함한다). */
export type KnownIngredient = {
  id: number;
  name: string;
  unit: IngredientUnit | null;
};

/** 검증을 통과한 재료 줄. */
export type ParsedRecipeLine =
  | {
      kind: "existing";
      ingredientId: number;
      /** 분량을 정하지 않는 재료면 null. */
      amount: number | null;
      /** 고칠 검색어. 고치지 않으면 null. */
      coupangQuery: string | null;
    }
  | {
      kind: "new";
      name: string;
      category: IngredientCategory;
      /** null이면 분량 없는 재료다 (단위 "분량 없음", v3 B3-29). 상시 재고로 만든다. */
      unit: IngredientUnit | null;
      coupangQuery: string;
      /** 분량 없는 재료면 null. */
      amount: number | null;
      /** 기준 분량당 영양. 값 없음이면 null. */
      nutrition: IngredientNutrition | null;
      /** 출처 글. 영양 값이 없거나 비웠으면 null. */
      nutritionSource: string | null;
    };

export type ParsedRecipe = {
  meal: RecipeMeal;
  /** 두 끼 레시피. undefined는 입력에 없었음(추가면 꺼짐, 수정이면 지금 값 그대로). */
  twoMeals: boolean | undefined;
  name: string;
  mainProtein: MainProtein | null;
  kcal: number;
  proteinG: number;
  /** 탄수화물·지방 g. null은 값 없음, undefined는 입력에 없었음(수정이면 지금 값 그대로). */
  carbG: number | null | undefined;
  fatG: number | null | undefined;
  /** 만드는 법. null은 없음, undefined는 입력에 없었음(수정이면 지금 값 그대로). */
  steps: string | null | undefined;
  lines: readonly ParsedRecipeLine[];
};

export type ParseRecipeResult =
  | { ok: true; recipe: ParsedRecipe }
  | {
      ok: false;
      errors: RecipeFieldError[];
      lineErrors: RecipeLineError[];
      carbFatErrors: CarbFatFieldError[];
      lineNutritionErrors: RecipeLineNutritionError[];
      stepsErrors: StepsFieldError[];
      mealsErrors: MealsFieldError[];
    };

/**
 * 입력 거절. errors는 레시피 항목, lineErrors는 재료 줄, carbFatErrors는 탄수·지방 칸(v2, B2-10),
 * lineNutritionErrors는 새 재료 줄의 영양 칸(v2, B2-26)의 오류다.
 * 넷 중 하나는 비어 있지 않다. 비어 있어도 항목은 늘 있다 (빈 배열).
 */
export type RecipeInputRefusal = {
  ok: false;
  reason: "invalid_input";
  errors: RecipeFieldError[];
  lineErrors: RecipeLineError[];
  carbFatErrors: CarbFatFieldError[];
  lineNutritionErrors: RecipeLineNutritionError[];
  /**
   * 만드는 법 칸의 오류 (B-5). 서버는 거절이면 늘 보낸다(빈 배열 포함). 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  stepsErrors?: StepsFieldError[];
  /**
   * 끼니 고르기의 오류 (v3 B3-23). 서버는 거절이면 늘 보낸다(빈 배열 포함). 옛 앱 빌드와 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  mealsErrors?: MealsFieldError[];
};

/**
 * 레시피 추가(addRecipe)의 결과.
 * recipeId는 새 레시피의 id다. 화면은 목록으로 돌아가면 되므로 쓰지 않아도 된다.
 * warnings: 칼로리·단백질이 그 끼니의 목표 범위(SPEC 2장) 밖이면 그 경고 (B-3, B2-40). 저장은 됐다(거절이 아니다).
 *   서버는 늘 보낸다(빈 배열 포함). 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
 */
export type AddRecipeResult =
  | { ok: true; recipeId: number; warnings?: TargetRangeWarning[] }
  | RecipeInputRefusal;

/**
 * 레시피 수정(updateRecipe)의 결과.
 * - not_found: 그런 레시피가 없다 (id가 양의 정수가 아닌 경우 포함)
 * - slot_locked: 간식 ↔ 점심·저녁으로 바꾸려 했다 (L2, v3 B3-23 1번). 옛 slot으로 지금 끼니에 없는 끼니를 보낸 것도 같다.
 *   점심·저녁 사이(점심만 ↔ 저녁만 ↔ 둘 다)는 meals로 바꿀 수 있다. 아무것도 바뀌지 않는다
 * - in_trash: 휴지통에 있는 레시피다 (v3 B3-21). 되살린 뒤에 고친다. 아무것도 바뀌지 않는다
 */
export type UpdateRecipeResult =
  | { ok: true; recipeId: number; warnings?: TargetRangeWarning[] }
  | RecipeInputRefusal
  | { ok: false; reason: "not_found" | "slot_locked" | "in_trash" };

/**
 * 비활성화·다시 활성화(setRecipeActive)의 결과.
 * - invalid_input: isActive가 참/거짓이 아니다
 * - not_found: 그런 레시피가 없다
 * - in_trash: 휴지통에 있는 레시피다 (v3 B3-21). 되살린 뒤에 바꾼다. 아무것도 바뀌지 않는다
 */
export type SetRecipeActiveResult =
  | { ok: true; isActive: boolean }
  | { ok: false; reason: "invalid_input" | "not_found" | "in_trash" };

type Parsed<T> = { ok: true; value: T } | { ok: false; code: RecipeErrorCode };

function fail(code: RecipeErrorCode): { ok: false; code: RecipeErrorCode } {
  return { ok: false, code };
}

function isBlank(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "")
  );
}

/** 글자 하나. 앞뒤 공백을 지운다. 비어 있으면 required다. */
function readRequiredText(value: unknown): Parsed<string> {
  if (isBlank(value)) return fail("required");
  if (typeof value !== "string") return fail("not_text");
  return { ok: true, value: value.trim() };
}

/** 고르는 값 하나. 비어 있으면 required, 목록에 없으면 invalid_choice다. */
function readChoice<T extends string>(
  value: unknown,
  choices: readonly T[],
): Parsed<T> {
  if (isBlank(value)) return fail("required");
  const choice = choices.find((item) => item === value);
  return choice === undefined
    ? fail("invalid_choice")
    : { ok: true, value: choice };
}

/** 숫자나 숫자 모양의 글자를 숫자로 읽는다. 비어 있으면 undefined, 읽을 수 없으면 NaN이다. */
function toNumber(value: unknown): number | undefined {
  if (isBlank(value)) return undefined;
  if (typeof value === "number") return value;
  if (typeof value === "string") return Number(value.trim());
  return Number.NaN;
}

function readInteger(value: unknown, min: number): Parsed<number> {
  const number = toNumber(value);
  if (number === undefined) return fail("required");
  if (!Number.isInteger(number)) return fail("not_integer");
  if (number < min || number > INTEGER_MAX) return fail("out_of_range");
  return { ok: true, value: number };
}

/**
 * 비워도 되는 0 이상의 정수 (탄수·지방, B2-10). 생략(undefined)은 undefined, 빈 값(null, 빈 글자)은 null(값 없음)이다.
 * 숫자나 숫자 모양의 글자를 받는다 (칼로리·단백질과 같다).
 */
function readOptionalInteger(
  value: unknown,
): Parsed<number | null | undefined> {
  if (value === undefined) return { ok: true, value: undefined };
  if (isBlank(value)) return { ok: true, value: null };
  return readInteger(value, 0);
}

/** 만드는 법. 생략은 undefined, 비우면 null. 앞뒤 공백만 떼고 안의 줄 바꿈은 지킨다. */
function readSteps(value: unknown): Parsed<string | null | undefined> {
  if (value === undefined) return { ok: true, value: undefined };
  if (isBlank(value)) return { ok: true, value: null };
  if (typeof value !== "string") return fail("not_text");
  const text = value.trim();
  if ([...text].length > RECIPE_STEPS_MAX_LENGTH) return fail("too_long");
  return { ok: true, value: text };
}

function readAmount(value: unknown): Parsed<number> {
  const number = toNumber(value);
  if (number === undefined) return fail("required");
  if (!Number.isFinite(number)) return fail("not_number");
  if (number <= 0 || number > AMOUNT_MAX) return fail("out_of_range");
  const scaled = number * 10 ** AMOUNT_DECIMALS;
  if (Math.abs(scaled - Math.round(scaled)) > 1e-9) return fail("too_precise");
  return { ok: true, value: number };
}

/**
 * 새 재료 줄의 단위와 분량 (v3 B3-29). 단위 "분량 없음"이면 단위 null·분량 null이고, 분량을 보냈으면 not_allowed다.
 * 그 밖의 단위는 분량이 필요하다. 오류는 { field, code }로 돌려준다 (줄 번호는 부르는 쪽이 붙인다).
 */
function readNewLineUnitAndAmount(item: Record<string, unknown>): {
  unit: Parsed<IngredientUnit | null>;
  amount: Parsed<number | null>;
} {
  if (item.unit === NO_AMOUNT_UNIT) {
    return {
      unit: { ok: true, value: null },
      amount: isBlank(item.amount)
        ? { ok: true, value: null }
        : fail("not_allowed"),
    };
  }
  return {
    unit: readChoice(item.unit, INGREDIENT_UNITS),
    amount: readAmount(item.amount),
  };
}

/** 선택 칸의 재료 id. 양의 정수나 그런 글자("12")다. */
function readIngredientId(value: unknown): Parsed<number> {
  if (isBlank(value)) return fail("required");
  const number = typeof value === "string" ? Number(value.trim()) : value;
  if (
    typeof number !== "number" ||
    !Number.isSafeInteger(number) ||
    number <= 0
  ) {
    return fail("unknown_ingredient");
  }
  return { ok: true, value: number };
}

/** 쿠팡 검색어. 비어 있으면 재료 이름이다 (Q10). */
function readCoupangQuery(value: unknown, name: string): Parsed<string> {
  if (isBlank(value)) return { ok: true, value: name };
  if (typeof value !== "string") return fail("not_text");
  return { ok: true, value: value.trim() };
}

/** 영양 값 하나: 0 이상, 상한 이하, 소수 둘째 자리까지. */
function readNutritionValue(value: unknown, max: number): Parsed<number> {
  const number = toNumber(value);
  if (number === undefined) return fail("required");
  if (!Number.isFinite(number)) return fail("not_number");
  if (number < 0 || number > max) return fail("out_of_range");
  const scaled = number * 10 ** NUTRITION_LIMITS.decimals;
  if (Math.abs(scaled - Math.round(scaled)) > 1e-9) return fail("too_precise");
  return { ok: true, value: number };
}

/**
 * 새 재료 줄의 영양 값과 출처 (B2-26). 네 값이 모두 비었으면 값 없음(null)이고, 일부만 있으면 빈 칸이 required다.
 * 영양 값이 없으면 출처는 저장하지 않는다.
 */
function readNewIngredientNutrition(item: Record<string, unknown>):
  | { ok: true; nutrition: IngredientNutrition | null; source: string | null }
  | {
      ok: false;
      errors: {
        field: NutritionField | "nutritionSource";
        code: RecipeErrorCode;
      }[];
    } {
  const raw = recordOf(item.nutrition);
  if (NUTRITION_FIELDS.every((field) => isBlank(raw[field]))) {
    return { ok: true, nutrition: null, source: null };
  }
  const errors: {
    field: NutritionField | "nutritionSource";
    code: RecipeErrorCode;
  }[] = [];
  const values: Partial<IngredientNutrition> = {};
  for (const field of NUTRITION_FIELDS) {
    const max =
      field === "kcal" ? NUTRITION_LIMITS.kcal : NUTRITION_LIMITS.grams;
    const parsed = readNutritionValue(raw[field], max);
    if (parsed.ok) values[field] = parsed.value;
    else errors.push({ field, code: parsed.code });
  }
  let source: string | null = null;
  const rawSource = item.nutritionSource;
  if (!isBlank(rawSource)) {
    if (typeof rawSource !== "string") {
      errors.push({ field: "nutritionSource", code: "not_text" });
    } else if ([...rawSource.trim()].length > NUTRITION_SOURCE_MAX_LENGTH) {
      errors.push({ field: "nutritionSource", code: "too_long" });
    } else {
      source = rawSource.trim();
    }
  }
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    nutrition: {
      kcal: values.kcal ?? 0,
      proteinG: values.proteinG ?? 0,
      carbG: values.carbG ?? 0,
      fatG: values.fatG ?? 0,
    },
    source,
  };
}

type MealChoice =
  | { ok: true; value: RecipeMeal }
  | { ok: false; field: "meals" | "slot"; code: RecipeErrorCode };

/**
 * 끼니 고르기 (B3-23). meals(끼니 배열)가 있으면 그것을, 없으면 옛 slot(끼니 하나)을 읽는다.
 * meals: 점심·저녁·간식만 받고, 비었으면 required, 간식과 점심·저녁을 함께면 snack_mixed다.
 */
function readMeal(raw: Record<string, unknown>): MealChoice {
  if (raw.meals === undefined) {
    const slot = readChoice(raw.slot, SLOTS);
    return slot.ok ? slot : { ok: false, field: "slot", code: slot.code };
  }
  const meals = raw.meals;
  if (meals === null || (Array.isArray(meals) && meals.length === 0)) {
    return { ok: false, field: "meals", code: "required" };
  }
  if (!Array.isArray(meals)) {
    return { ok: false, field: "meals", code: "invalid_choice" };
  }
  const slots = new Set<Slot>();
  for (const value of meals) {
    const slot = SLOTS.find((item) => item === value);
    if (slot === undefined) {
      return { ok: false, field: "meals", code: "invalid_choice" };
    }
    slots.add(slot);
  }
  if (slots.has("snack")) {
    return slots.size === 1
      ? { ok: true, value: "snack" }
      : { ok: false, field: "meals", code: "snack_mixed" };
  }
  if (slots.size === 2) return { ok: true, value: "lunch_dinner" };
  return { ok: true, value: slots.has("lunch") ? "lunch" : "dinner" };
}

/**
 * 수정(updateRecipe)에서 저장할 끼니를 정한다 (B3-23 1·7번). 돌려준 meals를 parseRecipeInput의 입력에 넣는다.
 * - meals를 보냄: 간식 ↔ 점심·저녁 바꾸기면 slot_locked. 그 밖은 보낸 그대로(잘못된 값은 parseRecipeInput이 mealsErrors로 거절).
 * - 옛 slot만 보냄(옛 앱 빌드): 지금 끼니에 그 끼니 칸이 들어 있으면 지금 끼니 그대로(둘 다인 레시피를 "lunch"로 저장해도 둘 다로 남는다).
 *   아니면 slot_locked (옛 앱은 수정에서 끼니를 바꾸지 못했다).
 * - 둘 다 없음: 지금 끼니 그대로.
 */
export function resolveUpdateMeals(
  input: unknown,
  stored: RecipeMeal,
): { ok: true; meals: unknown } | { ok: false; reason: "slot_locked" } {
  const raw = recordOf(input);
  const keep = { ok: true as const, meals: slotsOfMeal(stored) };
  if (raw.meals !== undefined) {
    const meal = readMeal(raw);
    if (meal.ok && (meal.value === "snack") !== (stored === "snack")) {
      return { ok: false, reason: "slot_locked" };
    }
    return { ok: true, meals: raw.meals };
  }
  if (raw.slot === undefined || raw.slot === null) return keep;
  const slot = SLOTS.find((item) => item === raw.slot);
  if (slot === undefined || !servesSlot(stored, slot)) {
    return { ok: false, reason: "slot_locked" };
  }
  return keep;
}

function recordOf(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : {};
}

function normalizeName(name: string): string {
  return name.trim();
}

/**
 * 레시피 폼의 입력을 검사한다. 통과하면 저장할 값을, 아니면 항목별·재료 줄별 오류를 돌려준다.
 * 한 항목에 오류는 하나만 나온다. 객체가 아닌 입력은 모든 항목이 빈 것으로 본다.
 * known은 지금 DB에 있는 재료 전부다 (재료 id 확인, 분량을 정하는 재료인지, 새 재료 이름이 겹치는지에 쓴다).
 */
export function parseRecipeInput(
  input: unknown,
  known: readonly KnownIngredient[],
): ParseRecipeResult {
  const raw = recordOf(input);
  const errors: RecipeFieldError[] = [];
  const lineErrors: RecipeLineError[] = [];

  const mealsErrors: MealsFieldError[] = [];
  const meal = readMeal(raw);
  if (!meal.ok) {
    if (meal.field === "meals") {
      mealsErrors.push({ field: "meals", code: meal.code });
    } else errors.push({ field: "slot", code: meal.code });
  }
  // 두 끼 분량 (B3-25): 참/거짓만, 간식에는 켤 수 없다 (DB 제약 recipes_two_meals_not_snack_check와 같다)
  let twoMeals: boolean | undefined;
  if (raw.twoMeals !== undefined && raw.twoMeals !== null) {
    if (typeof raw.twoMeals !== "boolean") {
      mealsErrors.push({ field: "twoMeals", code: "invalid_choice" });
    } else if (raw.twoMeals && meal.ok && meal.value === "snack") {
      mealsErrors.push({ field: "twoMeals", code: "not_allowed" });
    } else twoMeals = raw.twoMeals;
  }

  const name = readRequiredText(raw.name);
  if (!name.ok) errors.push({ field: "name", code: name.code });
  else if ([...name.value].length > RECIPE_NAME_MAX_LENGTH) {
    errors.push({ field: "name", code: "too_long" });
  }

  // 간식은 주 단백질이 없다. 점심·저녁은 반드시 있다 (DB 제약 recipes_main_protein_by_meal_check와 같다).
  let mainProtein: MainProtein | null = null;
  if (meal.ok && meal.value === "snack") {
    if (!isBlank(raw.mainProtein)) {
      errors.push({ field: "mainProtein", code: "not_allowed" });
    }
  } else {
    const parsed = readChoice(raw.mainProtein, MAIN_PROTEINS);
    if (parsed.ok) mainProtein = parsed.value;
    // 끼니를 고르지 않았으면 "주 단백질을 골라 주세요"는 아직 띄우지 않는다. 고를 수 없는 값만 알린다.
    else if (meal.ok || parsed.code === "invalid_choice") {
      errors.push({ field: "mainProtein", code: parsed.code });
    }
  }

  const kcal = readInteger(raw.kcal, 1);
  if (!kcal.ok) errors.push({ field: "kcal", code: kcal.code });

  const proteinG = readInteger(raw.proteinG, 0);
  if (!proteinG.ok) errors.push({ field: "proteinG", code: proteinG.code });

  const carbFatErrors: CarbFatFieldError[] = [];
  const carbG = readOptionalInteger(raw.carbG);
  if (!carbG.ok) carbFatErrors.push({ field: "carbG", code: carbG.code });
  const fatG = readOptionalInteger(raw.fatG);
  if (!fatG.ok) carbFatErrors.push({ field: "fatG", code: fatG.code });

  const stepsErrors: StepsFieldError[] = [];
  const steps = readSteps(raw.steps);
  if (!steps.ok) stepsErrors.push({ field: "steps", code: steps.code });

  const rawLines = Array.isArray(raw.ingredients) ? raw.ingredients : [];
  if (rawLines.length === 0) {
    errors.push({ field: "ingredients", code: "required" });
  }

  const knownById = new Map(known.map((item) => [item.id, item]));
  const knownNames = new Set(known.map((item) => normalizeName(item.name)));
  const usedIds = new Set<number>();
  const usedNewNames = new Set<string>();
  const lines: ParsedRecipeLine[] = [];
  const lineNutritionErrors: RecipeLineNutritionError[] = [];

  rawLines.forEach((rawLine: unknown, line) => {
    const before = lineErrors.length;
    const lineError = (field: RecipeLineField, code: RecipeErrorCode) => {
      lineErrors.push({ line, field, code });
    };
    const item = recordOf(rawLine);

    if (item.kind === "new") {
      const newName = readRequiredText(item.name);
      if (!newName.ok) lineError("newName", newName.code);
      else if ([...newName.value].length > INGREDIENT_NAME_MAX_LENGTH) {
        lineError("newName", "too_long");
      } else if (knownNames.has(newName.value)) {
        lineError("newName", "name_taken");
      } else if (usedNewNames.has(newName.value)) {
        lineError("newName", "duplicate");
      }
      if (newName.ok) usedNewNames.add(newName.value);

      const category = readChoice(item.category, INGREDIENT_CATEGORIES);
      if (!category.ok) lineError("category", category.code);
      const { unit, amount } = readNewLineUnitAndAmount(item);
      if (!unit.ok) lineError("unit", unit.code);
      const query = readCoupangQuery(
        item.coupangQuery,
        newName.ok ? newName.value : "",
      );
      if (!query.ok) lineError("coupangQuery", query.code);
      if (!amount.ok) lineError("amount", amount.code);
      // 분량 없는 재료는 영양 값을 갖지 않는다 (B3-29 10번). 보낸 값은 버린다
      const noAmount = unit.ok && unit.value === null;
      const nutrition = noAmount
        ? { ok: true as const, nutrition: null, source: null }
        : readNewIngredientNutrition(item);
      if (!nutrition.ok) {
        for (const error of nutrition.errors) {
          lineNutritionErrors.push({ line, ...error });
        }
      }

      if (
        lineErrors.length === before &&
        newName.ok &&
        category.ok &&
        unit.ok &&
        query.ok &&
        amount.ok &&
        nutrition.ok
      ) {
        lines.push({
          kind: "new",
          name: newName.value,
          category: category.value,
          unit: unit.value,
          coupangQuery: query.value,
          amount: amount.value,
          nutrition: nutrition.nutrition,
          nutritionSource: nutrition.source,
        });
      }
      return;
    }

    // kind가 "existing"이 아니거나 없는 줄은 재료를 고르지 않은 줄로 본다.
    const id = readIngredientId(
      item.kind === "existing" ? item.ingredientId : null,
    );
    if (!id.ok) {
      lineError("ingredient", id.code);
      return;
    }
    const ingredient = knownById.get(id.value);
    if (ingredient === undefined) {
      lineError("ingredient", "unknown_ingredient");
      return;
    }
    if (usedIds.has(ingredient.id)) lineError("ingredient", "duplicate");
    usedIds.add(ingredient.id);

    // 단위가 없는 재료(N5의 고정 5개)만 분량 없이 들어간다. 나머지는 상시 재고여도 분량이 있어야 한다.
    let amount: number | null = null;
    if (ingredient.unit === null) {
      if (!isBlank(item.amount)) lineError("amount", "not_allowed");
    } else {
      const parsed = readAmount(item.amount);
      if (parsed.ok) amount = parsed.value;
      else lineError("amount", parsed.code);
    }

    let coupangQuery: string | null = null;
    if (item.coupangQuery !== undefined && item.coupangQuery !== null) {
      const query = readCoupangQuery(item.coupangQuery, ingredient.name);
      if (query.ok) coupangQuery = query.value;
      else lineError("coupangQuery", query.code);
    }

    if (lineErrors.length === before) {
      lines.push({
        kind: "existing",
        ingredientId: ingredient.id,
        amount,
        coupangQuery,
      });
    }
  });

  if (
    errors.length > 0 ||
    lineErrors.length > 0 ||
    carbFatErrors.length > 0 ||
    lineNutritionErrors.length > 0 ||
    stepsErrors.length > 0 ||
    mealsErrors.length > 0 ||
    !meal.ok ||
    !name.ok ||
    !kcal.ok ||
    !proteinG.ok ||
    !carbG.ok ||
    !fatG.ok ||
    !steps.ok
  ) {
    return {
      ok: false,
      errors,
      lineErrors,
      carbFatErrors,
      lineNutritionErrors,
      stepsErrors,
      mealsErrors,
    };
  }
  return {
    ok: true,
    recipe: {
      meal: meal.value,
      twoMeals,
      name: name.value,
      mainProtein,
      kcal: kcal.value,
      proteinG: proteinG.value,
      carbG: carbG.value,
      fatG: fatG.value,
      steps: steps.value,
      lines,
    },
  };
}

/** 재료로 계산(B2-27)에 넘길 줄 하나: 이름, 단위, 분량(없으면 null), 기준 분량당 영양(없으면 null). */
export type NutritionEstimateLine = {
  name: string;
  unit: IngredientUnit | null;
  amount: number | null;
  nutrition: IngredientNutrition | null;
};

/** 재료로 계산의 입력 검사에 쓰는 기존 재료: 영양 값을 함께 가진다. */
export type KnownIngredientWithNutrition = KnownIngredient & {
  nutrition: IngredientNutrition | null;
};

export type ParseNutritionEstimateResult =
  | { ok: true; lines: NutritionEstimateLine[] }
  | {
      ok: false;
      lineErrors: RecipeLineError[];
      lineNutritionErrors: RecipeLineNutritionError[];
    };

/**
 * 재료로 계산(B2-27)의 입력 검사. input은 { ingredients: RecipeLineInput[] }로, 레시피 폼의 재료 줄 그대로다.
 * 레시피 저장(parseRecipeInput)과 같은 줄 규칙을 쓰되, 계산에 필요한 것만 본다:
 * - 기존 재료 줄: 재료 id, 분량 (단위가 없는 재료는 분량 없음). 영양 값은 DB 값이다 (보낸 값이 있어도 쓰지 않는다, Q58 B).
 * - 새 재료 줄: 이름, 단위, 분량, 아직 저장하지 않은 영양 값 (B2-27 4번). 이름 겹침·카테고리·검색어는 보지 않는다 (저장이 아니므로).
 * 재료가 0개면 빈 목록이다 (합계 0).
 */
export function parseNutritionEstimateInput(
  input: unknown,
  known: readonly KnownIngredientWithNutrition[],
): ParseNutritionEstimateResult {
  const raw = recordOf(input);
  const rawLines = Array.isArray(raw.ingredients) ? raw.ingredients : [];
  const knownById = new Map(known.map((item) => [item.id, item]));
  const lineErrors: RecipeLineError[] = [];
  const lineNutritionErrors: RecipeLineNutritionError[] = [];
  const lines: NutritionEstimateLine[] = [];

  rawLines.forEach((rawLine: unknown, line) => {
    const before = lineErrors.length + lineNutritionErrors.length;
    const lineError = (field: RecipeLineField, code: RecipeErrorCode) => {
      lineErrors.push({ line, field, code });
    };
    const item = recordOf(rawLine);

    if (item.kind === "new") {
      const name = readRequiredText(item.name);
      if (!name.ok) lineError("newName", name.code);
      const { unit, amount: readAmountValue } = readNewLineUnitAndAmount(item);
      // 분량 빈 새 재료 줄 (v3 묶음 바 B3-73 3번 (가)): AI 초안이 단위 있는 새 재료를 분량 없이 준 줄을 앱이 amountBlank: true로 보낸다.
      // 기존 재료 줄과 같이 비운 채면 더하지 않고 noAmountIngredients·blankAmountIngredients로 보인다. 레시피 저장은 전처럼 required다
      const amount: Parsed<number | null> =
        item.amountBlank === true &&
        unit.ok &&
        unit.value !== null &&
        isBlank(item.amount)
          ? { ok: true, value: null }
          : readAmountValue;
      if (!unit.ok) lineError("unit", unit.code);
      if (!amount.ok) lineError("amount", amount.code);
      // 분량 없는 새 재료는 계산에서 빠진다 (noAmountIngredients). 보낸 영양 값은 보지 않는다
      const nutrition =
        unit.ok && unit.value === null
          ? { ok: true as const, nutrition: null, source: null }
          : readNewIngredientNutrition(item);
      if (!nutrition.ok) {
        for (const error of nutrition.errors) {
          lineNutritionErrors.push({ line, ...error });
        }
      }
      if (
        lineErrors.length + lineNutritionErrors.length === before &&
        name.ok &&
        unit.ok &&
        amount.ok &&
        nutrition.ok
      ) {
        lines.push({
          name: name.value,
          unit: unit.value,
          amount: amount.value,
          nutrition: nutrition.nutrition,
        });
      }
      return;
    }

    const id = readIngredientId(
      item.kind === "existing" ? item.ingredientId : null,
    );
    if (!id.ok) {
      lineError("ingredient", id.code);
      return;
    }
    const ingredient = knownById.get(id.value);
    if (ingredient === undefined) {
      lineError("ingredient", "unknown_ingredient");
      return;
    }
    let amount: number | null = null;
    if (ingredient.unit === null) {
      if (!isBlank(item.amount)) lineError("amount", "not_allowed");
    } else if (item.amountBlank === true && isBlank(item.amount)) {
      // 분량 빈 줄 (v3 묶음 바 B3-72 6번): 폼을 연 때 분량이 비어 있던 줄을 앱이 amountBlank: true로 보낸다.
      // 비운 채면 더하지 않고 noAmountIngredients로 보인다. 표시가 없는 빈 분량은 전처럼 required다 (저장 검사도 그대로, ★14)
    } else {
      const parsed = readAmount(item.amount);
      if (parsed.ok) amount = parsed.value;
      else lineError("amount", parsed.code);
    }
    if (lineErrors.length + lineNutritionErrors.length === before) {
      lines.push({
        name: ingredient.name,
        unit: ingredient.unit,
        amount,
        nutrition: ingredient.nutrition,
      });
    }
  });

  if (lineErrors.length > 0 || lineNutritionErrors.length > 0) {
    return { ok: false, lineErrors, lineNutritionErrors };
  }
  return { ok: true, lines };
}
