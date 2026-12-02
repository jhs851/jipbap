/**
 * 입력 거절의 오류 코드를 문구로 바꾼다 (docs/design-v2.md 4.5 = v1 docs/design.md 4.4의 표 그대로).
 * 재료 줄의 오류는 줄 번호 대신 줄의 고정 이름(key)에 붙인다 (다음 저장 전에 줄을 지우거나 더해도 문구가 엉뚱한 줄로 가지 않게).
 */
import type { NutritionField } from "../../../domain/ingredient-nutrition.ts";
import {
  type CarbFatField,
  RECIPE_STEPS_MAX_LENGTH,
  type RecipeErrorCode,
  type RecipeField,
  type RecipeInputRefusal,
  type RecipeLineField,
} from "../../../domain/recipe-input.ts";
import { formatNumber } from "../plan/plan-format";
import type { LineDraft } from "./recipe-draft";

const UNKNOWN_CODE = "이 항목을 확인해 주세요.";
const KCAL_INVALID = "칼로리는 1 이상의 숫자로 입력해 주세요.";
const PROTEIN_INVALID = "단백질은 0 이상의 숫자로 입력해 주세요.";
const AMOUNT_INVALID = "분량은 0보다 큰 숫자로 입력해 주세요.";

type Messages = Partial<Record<RecipeErrorCode, string>>;

const FIELD_MESSAGES: Record<RecipeField, Messages> = {
  slot: { required: "슬롯을 골라 주세요." },
  name: { required: "이름을 입력해 주세요." },
  mainProtein: { required: "주 단백질을 골라 주세요." },
  kcal: {
    required: "칼로리를 입력해 주세요.",
    not_integer: KCAL_INVALID,
    out_of_range: KCAL_INVALID,
  },
  proteinG: {
    required: "단백질을 입력해 주세요.",
    not_integer: PROTEIN_INVALID,
    out_of_range: PROTEIN_INVALID,
  },
  ingredients: { required: "재료를 1개 이상 넣어 주세요." },
};

const LINE_MESSAGES: Record<RecipeLineField, Messages> = {
  ingredient: {
    required: "재료를 골라 주세요.",
    duplicate: "같은 재료가 이미 있습니다. 한 줄로 합쳐 주세요.",
  },
  amount: {
    required: AMOUNT_INVALID,
    not_number: AMOUNT_INVALID,
    out_of_range: AMOUNT_INVALID,
    too_precise: "분량은 소수 둘째 자리까지 입력해 주세요.",
    not_allowed: "이 재료는 분량을 정하지 않습니다. 다시 저장해 주세요.",
  },
  newName: {
    required: "새 재료의 이름을 입력해 주세요.",
    name_taken: "같은 이름의 재료가 이미 있습니다. 목록에서 골라 주세요.",
    duplicate: "같은 이름의 새 재료가 위 줄에 있습니다. 한 줄로 합쳐 주세요.",
  },
  category: {
    required: "카테고리를 골라 주세요.",
    invalid_choice: "카테고리를 골라 주세요.",
  },
  unit: {
    required: "단위를 골라 주세요.",
    invalid_choice: "단위를 골라 주세요.",
  },
  coupangQuery: {},
};

/** 탄수화물·지방 칸의 거절 문구 (13.4) */
const CARB_FAT_MESSAGES: Record<CarbFatField, Messages> = {
  carbG: {
    not_integer: "탄수화물은 소수 없이 숫자로 입력해 주세요.",
    out_of_range: "탄수화물은 0 이상으로 입력해 주세요.",
  },
  fatG: {
    not_integer: "지방은 소수 없이 숫자로 입력해 주세요.",
    out_of_range: "지방은 0 이상으로 입력해 주세요.",
  },
};

/** 끼니 묶음의 거절 문구 (design-v3 37.1). twoMeals는 두 끼 칸(38장, F3-16)이 붙인다 */
const MEALS_MESSAGES: Messages = {
  required: "끼니를 골라 주세요.",
  snack_mixed: "간식은 점심·저녁과 함께 고를 수 없습니다.",
};

/** 만드는 법 칸의 거절 문구 (22.2). not_text는 앱이 늘 글자를 보내 생기지 않는다 (그 밖 문구) */
const STEPS_MESSAGES: Messages = {
  too_long: `만드는 법은 ${formatNumber(RECIPE_STEPS_MAX_LENGTH)}자까지 넣을 수 있습니다.`,
};

/** 새 재료 영양 칸의 거절 문구 (15.6) */
type LineNutritionField = NutritionField | "nutritionSource";
const BOTH_OR_NONE = "네 칸을 모두 넣거나 모두 비워 주세요.";
const TOO_PRECISE = "소수 둘째 자리까지 입력해 주세요.";
const NOT_NUMBER = "숫자로 입력해 주세요.";
const gramsRange = (name: string) => `${name} 0~1,000 g 사이로 입력해 주세요.`;
const LINE_NUTRITION_MESSAGES: Record<LineNutritionField, Messages> = {
  kcal: {
    required: BOTH_OR_NONE,
    out_of_range: "칼로리는 0~10,000 사이로 입력해 주세요.",
    too_precise: TOO_PRECISE,
    not_number: NOT_NUMBER,
  },
  proteinG: {
    required: BOTH_OR_NONE,
    out_of_range: gramsRange("단백질은"),
    too_precise: TOO_PRECISE,
    not_number: NOT_NUMBER,
  },
  carbG: {
    required: BOTH_OR_NONE,
    out_of_range: gramsRange("탄수화물은"),
    too_precise: TOO_PRECISE,
    not_number: NOT_NUMBER,
  },
  fatG: {
    required: BOTH_OR_NONE,
    out_of_range: gramsRange("지방은"),
    too_precise: TOO_PRECISE,
    not_number: NOT_NUMBER,
  },
  nutritionSource: { too_long: "출처는 500자까지 입력할 수 있습니다." },
};

/** 레시피 항목 하나의 거절 문구 (4.5, 13.4). 표에 없는 조합이면 null (말로 시키기의 레시피 줄 사유, 18.1) */
export function recipeFieldErrorText(
  field: string,
  code: string,
): string | null {
  const messages: Messages | undefined =
    field in FIELD_MESSAGES
      ? FIELD_MESSAGES[field as RecipeField]
      : field in CARB_FAT_MESSAGES
        ? CARB_FAT_MESSAGES[field as CarbFatField]
        : undefined;
  return messages?.[code as RecipeErrorCode] ?? null;
}

export type FieldMessages = Partial<
  Record<RecipeField | CarbFatField | "steps" | "meals", string>
>;
export type LineMessages = Partial<
  Record<RecipeLineField | LineNutritionField, string>
>;

export type RecipeFormErrors = {
  fields: FieldMessages;
  /** 줄의 key → 항목별 문구 */
  lines: Record<string, LineMessages>;
};

export const NO_ERRORS: RecipeFormErrors = { fields: {}, lines: {} };

export function toFormErrors(
  refusal: RecipeInputRefusal,
  lines: readonly LineDraft[],
): RecipeFormErrors {
  const fields: FieldMessages = {};
  for (const { field, code } of refusal.errors) {
    fields[field] = FIELD_MESSAGES[field][code] ?? UNKNOWN_CODE;
  }
  for (const { field, code } of refusal.carbFatErrors) {
    fields[field] = CARB_FAT_MESSAGES[field][code] ?? UNKNOWN_CODE;
  }
  for (const { field, code } of refusal.mealsErrors ?? []) {
    if (field === "meals") fields.meals = MEALS_MESSAGES[code] ?? UNKNOWN_CODE;
  }
  for (const { code } of refusal.stepsErrors ?? []) {
    fields.steps = STEPS_MESSAGES[code] ?? UNKNOWN_CODE;
  }
  const byLine: Record<string, LineMessages> = {};
  for (const { line, field, code } of refusal.lineErrors) {
    const key = lines[line]?.key;
    if (key === undefined) continue;
    byLine[key] = {
      ...byLine[key],
      [field]: LINE_MESSAGES[field][code] ?? UNKNOWN_CODE,
    };
  }
  for (const { line, field, code } of refusal.lineNutritionErrors) {
    const key = lines[line]?.key;
    if (key === undefined) continue;
    byLine[key] = {
      ...byLine[key],
      [field]: LINE_NUTRITION_MESSAGES[field][code] ?? UNKNOWN_CODE,
    };
  }
  return { fields, lines: byLine };
}

/** 폼 맨 위의 실패 알림 (4.5) */
export function invalidNotice(refusal: RecipeInputRefusal): string {
  const count =
    refusal.errors.length +
    refusal.carbFatErrors.length +
    (refusal.stepsErrors?.length ?? 0) +
    (refusal.mealsErrors?.length ?? 0) +
    refusal.lineErrors.length +
    refusal.lineNutritionErrors.length;
  return `입력을 확인해 주세요. 고칠 곳이 ${count}곳 있습니다.`;
}

/** 항목이 놓인 묶음 (폼이 묶음마다 위치를 알린다, 15.1의 순서) */
const SECTION_OF: Record<RecipeField | CarbFatField | "meals", string> = {
  meals: "meal",
  slot: "meal",
  name: "recipe",
  mainProtein: "recipe",
  kcal: "nutrition",
  proteinG: "nutrition",
  carbG: "nutrition",
  fatG: "nutrition",
  ingredients: "ingredients",
};

/**
 * 화면 위에서 아래 순서의 맨 위 오류가 있는 묶음 (스크롤 대상). 끼니 → 레시피(이름·주 단백질) → 영양(칼로리·단백질·
 * 탄수화물·지방, 15.1) → 재료 0개 → 재료 줄(줄의 key) → 만드는 법(22.2, 재료 다음)
 */
export function firstErrorKey(
  errors: RecipeFormErrors,
  lines: readonly LineDraft[],
): string | null {
  const order: (RecipeField | CarbFatField | "meals")[] = [
    "meals",
    "slot",
    "name",
    "mainProtein",
    "kcal",
    "proteinG",
    "carbG",
    "fatG",
    "ingredients",
  ];
  const field = order.find((name) => errors.fields[name] !== undefined);
  if (field !== undefined) return SECTION_OF[field];
  const line = lines.find(
    (candidate) => errors.lines[candidate.key] !== undefined,
  );
  if (line !== undefined) return line.key;
  return errors.fields.steps === undefined ? null : "steps";
}
