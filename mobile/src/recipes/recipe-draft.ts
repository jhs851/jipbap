/**
 * 레시피 폼이 들고 있는 입력값과, 그것을 be의 입력(RecipeFormInput)으로 바꾸는 함수 (docs/design-v2.md 4.4·4.5, docs/api-v2.md 5.3. 웹 app/recipes/_form/recipe-draft.ts와 같은 규칙).
 * 검사는 하지 않는다. 저장을 누르면 서버가 검사한다 (4.4).
 */
import {
  type IngredientCategory,
  type IngredientUnit,
  NO_AMOUNT_UNIT,
} from "../../../domain/ingredient.ts";
import type { MainProtein, Slot } from "../../../domain/recipe.ts";
import type { RecipeDraft as AssistantRecipeDraft } from "../../../domain/recipe-draft.ts";
import type {
  RecipeFormInput,
  RecipeLineInput,
} from "../../../domain/recipe-input.ts";
import type {
  RecipeDetail,
  RecipeFormIngredient,
} from "../../../domain/recipe-pool-view.ts";
import { formatAmount } from "../shopping/shopping-format";

/** 재료 선택 칸의 값: 고르지 않음(""), 새 재료 만들기("new"), 기존 재료의 id */
export const NEW_INGREDIENT = "new";

export type LineDraft = {
  /** 화면에서 줄을 가리키는 고정 이름. 줄을 지우거나 더해도 바뀌지 않는다 (오류 문구의 자리, 포커스) */
  key: string;
  choice: string;
  amount: string;
  /** 기존 재료의 "고치기"를 눌렀는지. 누른 줄만 검색어를 보낸다 */
  isEditingQuery: boolean;
  /** 기존 재료의 고친 검색어, 또는 새 재료의 검색어 */
  coupangQuery: string;
  newName: string;
  category: IngredientCategory | "";
  /** 새 재료의 단위. "none"은 분량 없음 (분량 없는 재료로 만들어 상시 재고에 넣는다, design-v3 40.3) */
  unit: IngredientUnit | typeof NO_AMOUNT_UNIT | "";
  /** 새 재료의 기준 분량당 영양 (15.6). 네 칸을 모두 넣거나 모두 비운다. 입력한 글자 그대로 */
  nutrition: NutritionDraft;
  /** 새 재료의 영양 출처 (비워도 된다) */
  nutritionSource: string;
  /** 말로 시키기 초안(19.3)에서 온 새 재료의 AI 추정 영양 값. 칸을 고쳐도 알림 줄은 남는다 (15.6) */
  aiNutrition?: true;
  /** 말로 시키기 초안에서 단위가 맞지 않아 분량을 비운 기존 재료 (19.3 4'). 분량을 넣으면 안내가 사라진다 */
  unitMismatch?: true;
  /** 말로 시키기 초안에서 그 밖의 까닭으로 분량이 빈 줄 (design-v3 58.7-7 3·4번: 4b번 줄과 칸 표시) */
  draftBlank?: true;
  /**
   * 폼을 연 때 분량 빈 줄이던 줄 (재료 단위를 바꿔 생김 design-v3 58.7-5, api-v3 13.5. 초안의 분량 빈 줄 58.7-7 5번).
   * 재료로 계산에 amountBlank로 싣고, 분량을 채우면 영양 칸을 저절로 다시 계산한다
   */
  blankAtOpen?: true;
  /** 단위를 바꾸기 전 분량 `15 g` (★15). 서버가 줄 때만 */
  previousAmount?: string;
};

export type NutritionDraft = {
  kcal: string;
  proteinG: string;
  carbG: string;
  fatG: string;
};

export const EMPTY_NUTRITION: NutritionDraft = {
  kcal: "",
  proteinG: "",
  carbG: "",
  fatG: "",
};

/**
 * 폼의 끼니 고르기 (design-v3 37.1): 점심·저녁(둘 다) / 점심만 / 저녁만 / 간식. 서버의 meals 모양과는 mealsOfChoice로 바꾼다.
 */
export type MealChoice = "lunch_dinner" | "lunch" | "dinner" | "snack";

/** 화면 낱말 (37.0) */
export const MEAL_CHOICE_LABELS: Record<MealChoice, string> = {
  lunch_dinner: "점심·저녁",
  lunch: "점심만",
  dinner: "저녁만",
  snack: "간식",
};

/** 서버 meals(["lunch", "dinner"] 등, 순서·겹침 무관) → 고르기 값 */
export function mealChoiceOf(meals: readonly Slot[]): MealChoice {
  if (meals.includes("snack")) return "snack";
  const lunch = meals.includes("lunch");
  const dinner = meals.includes("dinner");
  if (lunch && dinner) return "lunch_dinner";
  return lunch ? "lunch" : "dinner";
}

/** 고르기 값이 쓰이는 끼니 칸 (점심·저녁이면 점심, 저녁 순서). 서버에 보내는 meals와 같다 */
export function mealsOfChoice(choice: MealChoice): Slot[] {
  return choice === "lunch_dinner" ? ["lunch", "dinner"] : [choice];
}

export type RecipeDraft = {
  meal: MealChoice;
  /** 두 끼 분량 (design-v3 38.1). 켜면 재료·분량·영양 칸은 두 끼 몫. 간식이면 보내지 않는다 */
  twoMeals: boolean;
  name: string;
  mainProtein: MainProtein | "";
  kcal: string;
  proteinG: string;
  /** 탄수화물·지방 g (13.4). 비어 있으면 "값 없음"으로 저장된다 (0과 다르다) */
  carbG: string;
  fatG: string;
  lines: LineDraft[];
  /** 만드는 법 (조리 순서·메모, 22.2). 비어 있으면 없음으로 저장된다 */
  steps: string;
};

export function emptyLine(key: string): LineDraft {
  return {
    key,
    choice: "",
    amount: "",
    isEditingQuery: false,
    coupangQuery: "",
    newName: "",
    category: "",
    unit: "",
    nutrition: EMPTY_NUTRITION,
    nutritionSource: "",
  };
}

/** 추가 폼: 아무것도 고르지 않았고 빈 재료 카드 1장으로 시작한다 (4.3) */
export function emptyDraft(): RecipeDraft {
  return {
    // 새 레시피의 처음 끼니는 점심·저녁 (design-v3 37.1, decisions 293행)
    meal: "lunch_dinner",
    twoMeals: false,
    name: "",
    mainProtein: "",
    kcal: "",
    proteinG: "",
    carbG: "",
    fatG: "",
    lines: [emptyLine("line-0")],
    steps: "",
  };
}

/** 수정 폼: 저장된 값으로 채운다. 재료 줄은 be가 준 순서(재료 id순) 그대로다 (2026-11-29 결정) */
export function draftFromRecipe(recipe: RecipeDetail): RecipeDraft {
  return {
    meal: mealChoiceOf(recipe.meals ?? [recipe.slot]),
    twoMeals: recipe.twoMeals ?? false,
    name: recipe.name,
    mainProtein: recipe.mainProtein ?? "",
    kcal: String(recipe.kcal),
    proteinG: String(recipe.proteinG),
    carbG: recipe.carbG === null ? "" : String(recipe.carbG),
    fatG: recipe.fatG === null ? "" : String(recipe.fatG),
    lines: recipe.lines.map((line, index) => ({
      ...emptyLine(`line-${index}`),
      choice: String(line.ingredientId),
      amount: line.amount === null ? "" : String(line.amount),
      ...(line.amountBlank === true ? { blankAtOpen: true as const } : {}),
      ...(line.previousAmount === undefined
        ? {}
        : {
            previousAmount: formatAmount(
              line.previousAmount.amount,
              line.previousAmount.unit,
            ),
          }),
    })),
    steps: recipe.steps ?? "",
  };
}

function text(value: string | number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}

/**
 * 말로 시키기가 준 레시피 초안으로 추가 폼을 채운다 (docs/design-v2.md 19.2, api-v2 10.13).
 * 새 재료는 "새 재료 만들기"를 고른 줄이고, AI가 추정한 영양 값이 있으면 그 칸들이 채워진다 (15.6).
 */
export function draftFromAssistant(
  input: AssistantRecipeDraft["input"],
): RecipeDraft {
  return {
    // 새 서버는 meals(점심·저녁 초안은 둘 다, B3-23 9번)를 준다. 옛 값 slot만 있으면 그 끼니만
    meal: mealChoiceOf(
      (input.meals as readonly Slot[] | null | undefined) ?? [input.slot],
    ),
    twoMeals: false,
    name: input.name,
    mainProtein:
      input.slot === "snack"
        ? ""
        : ((input.mainProtein ?? "") as RecipeDraft["mainProtein"]),
    kcal: String(input.kcal),
    proteinG: String(input.proteinG),
    carbG: String(input.carbG),
    fatG: String(input.fatG),
    // 글·링크에 순서가 있으면 AI가 옮긴 글, 메뉴 이름만이면 없음 (api-v2 10.13, 22.2)
    steps: input.steps ?? "",
    lines: input.ingredients.map((line, index): LineDraft => {
      const base = emptyLine(`line-${index}`);
      if (line.kind === "existing") {
        return {
          ...base,
          choice: text(line.ingredientId),
          amount: text(line.amount),
        };
      }
      const nutrition = line.nutrition ?? null;
      return {
        ...base,
        choice: NEW_INGREDIENT,
        newName: line.name,
        category: (line.category ?? "") as LineDraft["category"],
        unit: (line.unit ?? "") as LineDraft["unit"],
        coupangQuery: text(line.coupangQuery),
        amount: text(line.amount),
        nutrition:
          nutrition === null
            ? EMPTY_NUTRITION
            : {
                kcal: text(nutrition.kcal),
                proteinG: text(nutrition.proteinG),
                carbG: text(nutrition.carbG),
                fatG: text(nutrition.fatG),
              },
        nutritionSource: text(line.nutritionSource),
        ...(nutrition === null ? {} : { aiNutrition: true as const }),
      };
    }),
  };
}

/** 줄의 재료 이름: 기존 재료면 고른 재료, 새 재료면 넣은 이름. 고르지 않았으면 undefined */
export function lineName(
  line: LineDraft,
  ingredients: readonly RecipeFormIngredient[],
): string | undefined {
  if (line.choice === NEW_INGREDIENT) return line.newName.trim();
  return chosenIngredient(line, ingredients)?.name;
}

/**
 * 초안의 분량 빈 줄에 표시를 붙인다 (19.3 4', design-v3 58.7-7 3~5번). 이름은 서버가 준 목록이다 (앱이 단위로 짐작하지 않는다).
 * - 단위가 맞지 않아 비운 기존 재료: unitMismatch (4'번 줄과 칸 표시)
 * - 그 밖에 분량이 빈 줄(blankAmountIngredients): draftBlank (4b번 줄과 칸 표시)
 * - 둘 다 blankAtOpen: 채우면 저절로 다시 계산하고, 재료로 계산에 amountBlank로 보낸다
 * 서버가 blankAmountIngredients를 주지 않으면(B3-73 전) 단위가 맞지 않는 줄만 (58.7-7 9번).
 */
export function markDraftBlanks(
  draft: RecipeDraft,
  notes: {
    unitMismatchIngredients: readonly string[];
    blankAmountIngredients?: readonly string[];
  },
  ingredients: readonly RecipeFormIngredient[],
): RecipeDraft {
  const mismatch = notes.unitMismatchIngredients;
  const blank = notes.blankAmountIngredients ?? [];
  if (mismatch.length === 0 && blank.length === 0) return draft;
  return {
    ...draft,
    lines: draft.lines.map((line): LineDraft => {
      const name = lineName(line, ingredients);
      if (name === undefined || line.amount.trim() !== "") return line;
      const existing = line.choice !== NEW_INGREDIENT;
      if (existing && mismatch.includes(name)) {
        return { ...line, unitMismatch: true, blankAtOpen: true };
      }
      return blank.includes(name)
        ? { ...line, draftBlank: true, blankAtOpen: true }
        : line;
    }),
  };
}

/** 선택 칸에서 고른 기존 재료. 고르지 않았거나 새 재료면 undefined */
export function chosenIngredient(
  line: LineDraft,
  ingredients: readonly RecipeFormIngredient[],
) {
  if (line.choice === "" || line.choice === NEW_INGREDIENT) return undefined;
  return ingredients.find((item) => String(item.id) === line.choice);
}

function toLineInput(
  line: LineDraft,
  ingredients: readonly RecipeFormIngredient[],
  forEstimate: boolean,
): RecipeLineInput {
  if (line.choice === NEW_INGREDIENT) {
    // 분량 없음이면 분량·영양을 비워 보낸다 (분량을 보내면 거절, api-v3 6.4). 넣었던 값은 폼에 남는다 (40.3)
    const noAmount = line.unit === NO_AMOUNT_UNIT;
    return {
      kind: "new",
      name: line.newName,
      category: line.category || null,
      unit: line.unit || null,
      coupangQuery: line.coupangQuery,
      amount: noAmount ? null : line.amount,
      // 재료로 계산만: 초안에서 분량이 빈 채 온 새 재료 줄 (api-v3 17.3 (가), design-v3 58.7-7 6번)
      ...(forEstimate && !noAmount && line.blankAtOpen === true
        ? { amountBlank: true }
        : {}),
      // 네 칸이 모두 비었으면 값 없음 (B2-26). 일부만 넣으면 그대로 보내 서버가 빈 칸을 거절한다 (15.6)
      nutrition:
        noAmount || Object.values(line.nutrition).every((value) => value === "")
          ? null
          : line.nutrition,
      nutritionSource: line.nutritionSource,
    };
  }
  const ingredient = chosenIngredient(line, ingredients);
  return {
    kind: "existing",
    ingredientId: line.choice || null,
    // 분량을 정하지 않는 재료는 고르기 전에 적던 분량이 남아 있어도 언제나 비워 보낸다 (4.4)
    amount: ingredient?.noAmount ? null : line.amount,
    // "고치기"를 누른 줄만 보낸다. 생략하면 지금 검색어 그대로다
    ...(line.isEditingQuery ? { coupangQuery: line.coupangQuery } : {}),
    // 재료로 계산만: 연 때 분량 빈 줄이면 비운 채 보내도 거절하지 않고 계산에서 뺀다 (api-v3 13.5). 저장은 그대로 required (★14)
    ...(forEstimate && line.blankAtOpen === true ? { amountBlank: true } : {}),
  };
}

/**
 * 폼의 값을 be의 입력으로 바꾼다. 끼니는 늘 meals로 보낸다 (수정에서도 점심·저녁 사이는 바꿀 수 있다, api-v3 5.2).
 * 간식이면 주 단백질을 보내지 않는다 (화면에 그 칸이 없다).
 */
export function toFormInput(
  draft: RecipeDraft,
  ingredients: readonly RecipeFormIngredient[],
  options: { forEstimate?: boolean } = {},
): RecipeFormInput {
  return {
    meals: mealsOfChoice(draft.meal),
    twoMeals: draft.meal !== "snack" && draft.twoMeals,
    name: draft.name,
    mainProtein: draft.meal === "snack" ? null : draft.mainProtein || null,
    kcal: draft.kcal,
    proteinG: draft.proteinG,
    // 비우면 빈 글자로 보내 "값 없음"으로 저장한다 (api-v2 5.3. 생략하면 수정에서 지금 값이 남는다)
    carbG: draft.carbG,
    fatG: draft.fatG,
    // 비우면 빈 글자로 보내 없음으로 저장한다 (생략하면 수정에서 지금 값이 남는다, api-v2 5.3 만드는 법)
    steps: draft.steps,
    ingredients: draft.lines.map((line) =>
      toLineInput(line, ingredients, options.forEstimate === true),
    ),
  };
}
