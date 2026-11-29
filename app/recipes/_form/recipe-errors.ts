/**
 * 입력 거절의 오류 코드를 docs/design.md 4.4의 문구로 바꾸고, 화면의 자리(입력 칸 id)에 붙인다 (docs/api.md 18장).
 * 재료 줄의 오류는 줄 번호(0부터) 대신 줄의 고정 이름(key)에 붙여 둔다. 다음 저장 전에 줄을 지우거나 더해도
 * 문구가 엉뚱한 줄로 옮겨 가지 않게 하기 위해서다 (4.4: 입력하는 도중에 문구를 지우지 않는다).
 */
import type {
  RecipeErrorCode,
  RecipeField,
  RecipeInputRefusal,
  RecipeLineField,
} from "@/domain/recipe-input";
import {
  type LineDraft,
  NEW_INGREDIENT,
  type RecipeDraft,
} from "./recipe-draft";

/** 표에 없는 오류 코드 (4.4의 맨 아래 줄) */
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

export type FieldMessages = Partial<Record<RecipeField, string>>;
export type LineMessages = Partial<Record<RecipeLineField, string>>;

export type RecipeFormErrors = {
  fields: FieldMessages;
  /** 줄의 key → 항목별 문구 */
  lines: Record<string, LineMessages>;
};

export const NO_ERRORS: RecipeFormErrors = { fields: {}, lines: {} };

/** 레시피 항목 입력 칸의 id. 오류 문구의 연결과 포커스에 쓴다 */
export const FIELD_IDS: Record<RecipeField, string> = {
  slot: "recipe-slot",
  name: "recipe-name",
  mainProtein: "recipe-main-protein",
  kcal: "recipe-kcal",
  proteinG: "recipe-protein",
  ingredients: "recipe-ingredients",
};

/** 재료 줄 입력 칸의 id */
export function lineFieldId(key: string, field: RecipeLineField) {
  return `${key}-${field}`;
}

export function errorIdOf(inputId: string) {
  return `${inputId}-error`;
}

export function toFormErrors(
  refusal: RecipeInputRefusal,
  lines: readonly LineDraft[],
): RecipeFormErrors {
  const fields: FieldMessages = {};
  for (const { field, code } of refusal.errors) {
    fields[field] = FIELD_MESSAGES[field][code] ?? UNKNOWN_CODE;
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
  return { fields, lines: byLine };
}

/** 4.4의 실패 알림 */
export function invalidNotice(refusal: RecipeInputRefusal) {
  const count = refusal.errors.length + refusal.lineErrors.length;
  return `입력을 확인해 주세요. 고칠 곳이 ${count}곳 있습니다.`;
}

/** 화면 위에서 아래 순서의 레시피 항목 (칼로리와 단백질은 한 줄에 왼쪽부터) */
const FIELD_ORDER: readonly Exclude<RecipeField, "ingredients">[] = [
  "slot",
  "name",
  "mainProtein",
  "kcal",
  "proteinG",
];

const EXISTING_LINE_ORDER: readonly RecipeLineField[] = [
  "ingredient",
  "amount",
  "coupangQuery",
];
const NEW_LINE_ORDER: readonly RecipeLineField[] = [
  "ingredient",
  "newName",
  "category",
  "unit",
  "coupangQuery",
  "amount",
];

/**
 * 포커스를 보낼 맨 위의 오류 항목 (4.4). 입력 칸이 없는 자리(분량 없는 재료의 분량, 재료 0개)는
 * 그 자리에서 가장 가까운 누를 수 있는 곳(그 줄의 선택 칸, "+ 재료 추가")으로 보낸다.
 */
export function firstErrorTarget(
  errors: RecipeFormErrors,
  draft: RecipeDraft,
  isNoAmount: (line: LineDraft) => boolean,
): string | null {
  for (const field of FIELD_ORDER) {
    if (errors.fields[field] !== undefined) return FIELD_IDS[field];
  }
  if (errors.fields.ingredients !== undefined) return FIELD_IDS.ingredients;
  for (const line of draft.lines) {
    const messages = errors.lines[line.key];
    if (messages === undefined) continue;
    const order =
      line.choice === NEW_INGREDIENT ? NEW_LINE_ORDER : EXISTING_LINE_ORDER;
    const field = order.find((name) => messages[name] !== undefined);
    if (field === undefined) continue;
    const hasNoInput =
      (field === "amount" && isNoAmount(line)) ||
      (field === "coupangQuery" &&
        !line.isEditingQuery &&
        line.choice !== NEW_INGREDIENT);
    return lineFieldId(line.key, hasNoInput ? "ingredient" : field);
  }
  return null;
}
