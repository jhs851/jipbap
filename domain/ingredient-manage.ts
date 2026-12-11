/**
 * 재료 관리: 재료 지우기와 단위 바꾸기, 분량 빈 줄 (v3 묶음 바 C-9, B3-67·B3-68·B3-72, docs/api-v3.md 13장).
 * DB도 Next.js도 모르는 순수 함수와 타입이다. data/ingredient-manage.ts가 DB에서 읽은 값으로 부른다.
 *
 * - 지우기 (Q-V3-53 C, 429행): 그 재료를 쓰는 레시피(휴지통 포함)에서 그 재료 줄을 빼고 재료를 지운다.
 *   그 재료 하나만 든 레시피가 있으면 거절한다 (★12: 레시피는 재료가 하나 이상이어야 한다).
 * - 단위 바꾸기 (Q-V3-54 C, 430행): 그 재료를 쓰는 레시피 줄의 분량을 비운다. 줄은 남는다. 단위끼리 환산하지 않는다.
 *   바꾸기 전 분량과 단위는 줄에 참고로 남는다 (★15). "분량 없음"으로 바꾸면 줄은 단위 없는 줄이 된다 (분량 빈 줄이 아님).
 * - 다시 계산 (Q-V3-57 B, 434행, ★16·17): 두 경우 모두 바뀐 줄로 그 레시피들의 칼로리·단백질·탄수·지방을
 *   "재료로 계산"(domain/recipe-nutrition.ts)과 같은 규칙으로 다시 계산해 덮어쓴다. 두 끼 레시피는 두 끼 몫 그대로다.
 *   칼로리가 0 이하로 나오면(계산할 수 있는 줄이 없음) 영양 값을 그대로 두고 줄만 바꾼다 (★17, DB의 recipes_kcal_check).
 * - 미리 보기와 실제 바꾸기는 같은 함수(planIngredientDeletion, planUnitChange)를 쓴다. 그래서 미리 보기의 "바뀔 값"과
 *   바꾼 뒤의 값이 같다 (B3-67 2번). 그 사이 다른 쓰기가 있었으면 바꾸는 때의 값으로 다시 센다.
 */
import {
  INGREDIENT_UNITS,
  type IngredientCategory,
  type IngredientUnit,
} from "./ingredient.ts";
import {
  type IngredientNutrition,
  type NutritionBasis,
  nutritionBasisOf,
} from "./ingredient-nutrition.ts";
import {
  type MainProtein,
  perMealValue,
  type RecipeMeal,
  type Slot,
  slotsOfMeal,
} from "./recipe.ts";
import { estimateRecipeNutrition } from "./recipe-nutrition.ts";

/** 바꾸기 전 분량과 단위 (★15). 화면은 `15 g`으로 보인다. */
export type PreviousAmount = { amount: number; unit: IngredientUnit };

/**
 * 레시피 재료 줄 하나의 분량 상태.
 * - amount: 분량이 있는 줄 (`간장 15 ml`)
 * - no_amount: 단위가 없는 재료의 줄 (`김치 분량 없음`)
 * - blank: 단위가 있는 재료인데 분량이 빈 줄 (분량 빔). previous는 바꾸기 전 분량이고, 없으면 null이다
 *   (원래 단위가 없던 재료를 단위로 바꾼 줄 등)
 */
export type RecipeLineState =
  | { kind: "amount"; amount: number; unit: IngredientUnit }
  | { kind: "no_amount" }
  | { kind: "blank"; previous: PreviousAmount | null };

/** DB 줄 값으로 분량 상태를 정한다. unit은 지금 재료의 단위다. */
export function lineStateOf(
  unit: IngredientUnit | null,
  amount: number | null,
  previous: PreviousAmount | null,
): RecipeLineState {
  if (unit === null) return { kind: "no_amount" };
  if (amount === null) return { kind: "blank", previous };
  return { kind: "amount", amount, unit };
}

/** 분량 빈 줄인가: 단위가 있는 재료인데 분량이 없다 (tickets-v3 바-3 공통 용어 "분량 빈 줄"). */
export function isBlankAmountLine(
  unit: IngredientUnit | null,
  amount: number | null,
): boolean {
  return unit !== null && amount === null;
}

/** 다시 계산에 쓰는 레시피 재료 줄 하나. 재료 값은 지금 재료 표의 값이다. */
export type ManagedLine = {
  ingredientId: number;
  name: string;
  unit: IngredientUnit | null;
  amount: number | null;
  previous: PreviousAmount | null;
  nutrition: IngredientNutrition | null;
};

/** 영향을 셀 레시피 하나와 그 재료 줄 전부 (줄은 재료 id순). */
export type ManagedRecipe = {
  id: number;
  name: string;
  meal: RecipeMeal;
  mainProtein: MainProtein | null;
  twoMeals: boolean;
  isActive: boolean;
  /** 휴지통에 있는가 (hidden_at). */
  inTrash: boolean;
  kcal: number;
  proteinG: number;
  carbG: number | null;
  fatG: number | null;
  lines: readonly ManagedLine[];
};

/** 레시피의 저장 영양 값. 두 끼 레시피는 두 끼 몫이다. */
export type RecipeNutritionValues = {
  kcal: number;
  proteinG: number;
  carbG: number | null;
  fatG: number | null;
};

/** 화면의 한 끼 몫 값 (두 끼 레시피면 반, 아니면 그대로. domain/recipe.ts perMealValue). */
export type PerMealNutrition = { kcal: number; proteinG: number };

/** 레시피를 가리키는 짧은 값 (화면의 그림·이름·알약). */
export type ManagedRecipeSummary = {
  id: number;
  name: string;
  /** 쓰일 끼니 (["lunch"], ["dinner"], ["lunch", "dinner"], ["snack"]). */
  meals: Slot[];
  mainProtein: MainProtein | null;
  twoMeals: boolean;
  isActive: boolean;
  inTrash: boolean;
};

/**
 * 재료 지우기·단위 바꾸기로 레시피 하나에 생기는 일 (미리 보기 한 칸, 화면 명세(v3) 58.4).
 * - lineBefore → lineAfter: 그 재료 줄의 지금 상태와 바뀐 뒤 상태. 지우기면 lineAfter가 null이다 (줄이 빠짐).
 * - recalculated: 다시 계산해 덮어쓰는가. false면 ★17(계산할 수 있는 줄이 없음)이라 영양 값을 그대로 두고 after가 before와 같다.
 * - before·after: 저장 값 (두 끼 레시피는 두 끼 몫). beforePerMeal·afterPerMeal: 화면에 보일 한 끼 몫 (두 끼 레시피는 반).
 * - zeroIngredients: 다시 계산에서 0으로 빠지는 재료 이름 (바뀐 뒤 줄 기준, 줄 순서). 단위 없는 줄, 분량 빈 줄, 영양 값이 없는 재료.
 */
export type RecipeImpact = ManagedRecipeSummary & {
  lineBefore: RecipeLineState;
  lineAfter: RecipeLineState | null;
  recalculated: boolean;
  before: RecipeNutritionValues;
  after: RecipeNutritionValues;
  beforePerMeal: PerMealNutrition;
  afterPerMeal: PerMealNutrition;
  zeroIngredients: string[];
};

/** 다시 계산한 결과. kcal이 0 이하면 null이다 (★17: 그대로 둔다). */
export function recalculateNutrition(
  lines: readonly ManagedLine[],
): RecipeNutritionValues | null {
  const estimate = estimateRecipeNutrition(lines);
  if (estimate.kcal <= 0) return null;
  return {
    kcal: estimate.kcal,
    proteinG: estimate.proteinG,
    carbG: estimate.carbG,
    fatG: estimate.fatG,
  };
}

/** 다시 계산에서 0으로 빠지는 재료 이름 (줄 순서). 규칙은 estimateRecipeNutrition과 같다. */
function zeroIngredientsOf(lines: readonly ManagedLine[]): string[] {
  return lines
    .filter(
      (line) =>
        line.unit === null || line.amount === null || line.nutrition === null,
    )
    .map((line) => line.name);
}

function summaryOf(recipe: ManagedRecipe): ManagedRecipeSummary {
  return {
    id: recipe.id,
    name: recipe.name,
    meals: slotsOfMeal(recipe.meal),
    mainProtein: recipe.mainProtein,
    twoMeals: recipe.twoMeals,
    isActive: recipe.isActive,
    inTrash: recipe.inTrash,
  };
}

function perMealOf(
  values: RecipeNutritionValues,
  twoMeals: boolean,
): PerMealNutrition {
  return {
    kcal: perMealValue(values.kcal, twoMeals),
    proteinG: perMealValue(values.proteinG, twoMeals),
  };
}

function stateOfLine(line: ManagedLine): RecipeLineState {
  return lineStateOf(line.unit, line.amount, line.previous);
}

/** 레시피 하나의 영향: 바뀐 줄(nextLines)로 다시 계산한다. */
function impactOf(
  recipe: ManagedRecipe,
  ingredientId: number,
  nextLines: readonly ManagedLine[],
): RecipeImpact {
  const target = recipe.lines.find(
    (line) => line.ingredientId === ingredientId,
  );
  if (target === undefined) {
    throw new Error(
      `레시피 ${recipe.id}에 재료 ${ingredientId}의 줄이 없다 (넘긴 쪽의 실수)`,
    );
  }
  const nextTarget = nextLines.find(
    (line) => line.ingredientId === ingredientId,
  );
  const before: RecipeNutritionValues = {
    kcal: recipe.kcal,
    proteinG: recipe.proteinG,
    carbG: recipe.carbG,
    fatG: recipe.fatG,
  };
  const recalculated = recalculateNutrition(nextLines);
  const after = recalculated ?? before;
  return {
    ...summaryOf(recipe),
    lineBefore: stateOfLine(target),
    lineAfter: nextTarget === undefined ? null : stateOfLine(nextTarget),
    recalculated: recalculated !== null,
    before,
    after,
    beforePerMeal: perMealOf(before, recipe.twoMeals),
    afterPerMeal: perMealOf(after, recipe.twoMeals),
    zeroIngredients: zeroIngredientsOf(nextLines),
  };
}

/** 미리 보기·결과의 레시피 순서: 이름 가나다순, 휴지통 레시피는 맨 뒤 (화면 명세(v3) 58.4 be 제안). 이름이 같으면 id순. */
export function compareManagedRecipes(
  a: { name: string; inTrash: boolean; id: number },
  b: { name: string; inTrash: boolean; id: number },
): number {
  return (
    Number(a.inTrash) - Number(b.inTrash) ||
    a.name.localeCompare(b.name, "ko") ||
    a.id - b.id
  );
}

/** 영향 목록을 다시 계산하는 레시피(recipes)와 그대로 두는 레시피(keptRecipes, ★17)로 나눈다. */
function splitImpacts(impacts: RecipeImpact[]): {
  recipes: RecipeImpact[];
  keptRecipes: RecipeImpact[];
} {
  const sorted = [...impacts].sort(compareManagedRecipes);
  return {
    recipes: sorted.filter((impact) => impact.recalculated),
    keptRecipes: sorted.filter((impact) => !impact.recalculated),
  };
}

/** 이 재료 하나만 든 레시피 (★12). 지우기를 막는다. */
export type BlockingRecipe = { id: number; name: string; inTrash: boolean };

/**
 * 재료 지우기의 계획. recipes는 그 재료를 쓰는 레시피 전부(휴지통 포함)다.
 * - blockedBy가 비어 있지 않으면 지울 수 없다 (★12). recipes·keptRecipes는 그래도 센다(화면이 쓰지 않는다).
 * - recipes: 줄을 빼고 다시 계산하는 레시피. keptRecipes: 줄만 빼고 영양 값을 그대로 두는 레시피 (★17).
 */
export type IngredientDeletionPlan = {
  blockedBy: BlockingRecipe[];
  recipes: RecipeImpact[];
  keptRecipes: RecipeImpact[];
};

export function planIngredientDeletion(
  ingredientId: number,
  recipes: readonly ManagedRecipe[],
): IngredientDeletionPlan {
  const blockedBy = recipes
    .filter(
      (recipe) =>
        recipe.lines.length === 1 &&
        recipe.lines[0]?.ingredientId === ingredientId,
    )
    .sort(compareManagedRecipes)
    .map(({ id, name, inTrash }) => ({ id, name, inTrash }));
  const impacts = recipes.map((recipe) =>
    impactOf(
      recipe,
      ingredientId,
      recipe.lines.filter((line) => line.ingredientId !== ingredientId),
    ),
  );
  return { blockedBy, ...splitImpacts(impacts) };
}

/** 단위 바꾸기의 대상 재료 (지금 값). */
export type UnitChangeIngredient = {
  id: number;
  unit: IngredientUnit | null;
};

/**
 * 단위 바꾸기의 계획. recipes는 그 재료를 쓰는 레시피 전부(휴지통 포함)다.
 * - same: 같은 단위로 바꿈. 아무것도 바꾸지 않는다 (B3-68 6번). recipes·keptRecipes는 빈 목록이다.
 * - lines: 레시피마다 그 재료 줄의 바뀐 뒤 분량과 바꾸기 전 분량 (DB에 쓸 값).
 */
export type UnitChangePlan = {
  same: boolean;
  recipes: RecipeImpact[];
  keptRecipes: RecipeImpact[];
  lines: {
    recipeId: number;
    amount: null;
    previous: PreviousAmount | null;
  }[];
};

/**
 * 단위를 바꾼 뒤의 그 재료 줄. 분량은 늘 비운다.
 * - 새 단위가 없음(분량 없음): 단위 없는 줄이 된다. 바꾸기 전 분량은 남기지 않는다 (채울 것이 없다, D3-33 5번).
 * - 새 단위가 있음: 분량 빈 줄이 된다. 바꾸기 전 분량은 지금 분량과 단위다. 이미 분량 빈 줄이면 처음에 남긴 값을 그대로 둔다
 *   (g → ml → 개로 두 번 바꿔도 처음 분량 `15 g`이 남는다). 단위가 없던 줄(분량 없음 → 단위)은 남길 값이 없다.
 */
function nextLineOfUnitChange(
  line: ManagedLine,
  newUnit: IngredientUnit | null,
): ManagedLine {
  const previous: PreviousAmount | null =
    newUnit === null
      ? null
      : line.unit !== null && line.amount !== null
        ? { amount: line.amount, unit: line.unit }
        : line.previous;
  // 단위를 바꾸면 재료의 영양 값이 빈다 (★5). 그래서 이 줄은 다시 계산에서 0으로 빠진다.
  return { ...line, unit: newUnit, amount: null, previous, nutrition: null };
}

export function planUnitChange(
  ingredient: UnitChangeIngredient,
  newUnit: IngredientUnit | null,
  recipes: readonly ManagedRecipe[],
): UnitChangePlan {
  if (ingredient.unit === newUnit) {
    return { same: true, recipes: [], keptRecipes: [], lines: [] };
  }
  const impacts: RecipeImpact[] = [];
  const lines: UnitChangePlan["lines"] = [];
  for (const recipe of recipes) {
    const nextLines = recipe.lines.map((line) =>
      line.ingredientId === ingredient.id
        ? nextLineOfUnitChange(line, newUnit)
        : line,
    );
    const target = nextLines.find(
      (line) => line.ingredientId === ingredient.id,
    );
    if (target === undefined) {
      throw new Error(
        `레시피 ${recipe.id}에 재료 ${ingredient.id}의 줄이 없다 (넘긴 쪽의 실수)`,
      );
    }
    impacts.push(impactOf(recipe, ingredient.id, nextLines));
    lines.push({
      recipeId: recipe.id,
      amount: null,
      previous: target.previous,
    });
  }
  return { same: false, ...splitImpacts(impacts), lines };
}

/** 재료 관리 목록의 재료 하나 (화면 명세(v3) 58.2, 58.11 1번). */
export type IngredientManageItem = {
  id: number;
  name: string;
  category: IngredientCategory;
  /** 단위. null이면 분량 없음. */
  unit: IngredientUnit | null;
  /** 지금 상시 재고인가. 기본 품목은 늘 true다. */
  isStaple: boolean;
  /** 기본 품목인가 (시드의 분량 없는 5개, 상시 재고에서 뺄 수 없다). 단위를 바꾸면 false가 된다 (B3-68 5번). */
  isFixedStaple: boolean;
  /** 이 재료를 쓰는 레시피 수 (휴지통 포함). */
  recipeCount: number;
  /** 그중 이 재료 줄이 분량 빈 줄인 레시피 수 (휴지통 포함). 0이면 **분량 빔** 알약이 없다. */
  blankRecipeCount: number;
};

/** 재료 관리 목록 (58.2). 카테고리 순서(단백질, 탄수화물, 채소·양념) → 이름 가나다순. */
export type IngredientManageListView = {
  ingredients: IngredientManageItem[];
};

/** 재료 화면의 쓰는 레시피 한 칸 (58.3-1). line은 이 재료 줄의 분량 상태다. */
export type IngredientRecipeUse = ManagedRecipeSummary & {
  line: RecipeLineState;
};

/** 재료 화면 (58.3, 58.11 2번). */
export type IngredientDetailView = IngredientManageItem & {
  /** 기준 분량당 영양 (basis는 `100 g당` 등). 없으면 null(값 없음). 단위가 없는 재료는 늘 null이다. */
  nutrition: (IngredientNutrition & { basis: NutritionBasis }) | null;
  /** 저장한 쿠팡 상품. 없으면 null. unitAmount는 상품 1개의 양(재료 단위)이고, 없으면 null이다. */
  coupangProduct: { unitAmount: number | null } | null;
  /** 살 수 있는 묶음 크기 (계란 [10, 15]). 없으면 null. */
  packSize: number[] | null;
  /** 쓰는 레시피. 분량 빔 칸이 먼저, 그다음 이름 가나다순, 휴지통 레시피는 맨 뒤 (58.3-1). */
  recipes: IngredientRecipeUse[];
};

/** 재료 화면의 쓰는 레시피 순서 (58.3-1): 휴지통이 아닌 것 중 분량 빔이 먼저 → 이름 → 휴지통은 맨 뒤. */
export function compareIngredientUses(
  a: IngredientRecipeUse,
  b: IngredientRecipeUse,
): number {
  const blank = (use: IngredientRecipeUse) =>
    !use.inTrash && use.line.kind === "blank" ? 0 : 1;
  return (
    Number(a.inTrash) - Number(b.inTrash) ||
    blank(a) - blank(b) ||
    a.name.localeCompare(b.name, "ko") ||
    a.id - b.id
  );
}

/** 재료 화면의 쓰는 레시피 칸을 만든다. */
export function toIngredientRecipeUse(
  recipe: ManagedRecipe,
  ingredientId: number,
): IngredientRecipeUse {
  const line = recipe.lines.find((item) => item.ingredientId === ingredientId);
  if (line === undefined) {
    throw new Error(
      `레시피 ${recipe.id}에 재료 ${ingredientId}의 줄이 없다 (넘긴 쪽의 실수)`,
    );
  }
  return { ...summaryOf(recipe), line: stateOfLine(line) };
}

/** 기준 분량을 붙인 영양 값. 단위가 없거나 값이 없으면 null. */
export function nutritionWithBasis(
  unit: IngredientUnit | null,
  nutrition: IngredientNutrition | null,
): (IngredientNutrition & { basis: NutritionBasis }) | null {
  const basis = nutritionBasisOf(unit);
  return basis === null || nutrition === null ? null : { ...nutrition, basis };
}

/** 재료 미리 보기에 함께 오는 재료 값. */
export type ManagedIngredientHeader = {
  id: number;
  name: string;
  category: IngredientCategory;
  unit: IngredientUnit | null;
  isStaple: boolean;
  isFixedStaple: boolean;
};

/**
 * 지우기 미리 보기 (B3-67 2번, 58.5). 아무것도 바꾸지 않는다.
 * - blockedBy가 비어 있지 않으면 지울 수 없다 (★12, 화면은 "지울 수 없음" 경고창).
 * - recipes가 비고 keptRecipes도 비면 쓰는 레시피가 없다 (짧은 경고창, D3-32 3번).
 * - alsoDeleted: 함께 지워지는 것 (D3-32 4번). staple은 상시 재고(기본 품목 포함)인가.
 */
export type IngredientDeletePreview = IngredientDeletionPlan & {
  ingredient: ManagedIngredientHeader;
  /** 이 재료를 쓰는 레시피 수 (휴지통 포함) = recipes + keptRecipes. */
  recipeCount: number;
  /** 그중 휴지통 레시피 수 (58.5 요약 1번 줄 괄호). */
  trashRecipeCount: number;
  alsoDeleted: {
    coupangProduct: boolean;
    staple: boolean;
    haveAtHome: boolean;
  };
};

/**
 * 지우기 결과 (B3-67).
 * - ok: 지웠다. recalculatedCount는 영양 값을 다시 계산한 레시피 수, keptCount는 그대로 둔 레시피 수 (★17).
 * - not_found: 그런 재료가 없다 (이미 지웠거나 다른 사람의 재료 번호)
 * - only_ingredient: 이 재료 하나만 든 레시피가 있다 (★12). recipes가 그 레시피다. 아무것도 지우지 않는다.
 */
export type DeleteIngredientResult =
  | { ok: true; recalculatedCount: number; keptCount: number }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "only_ingredient"; recipes: BlockingRecipe[] };

/**
 * 단위 바꾸기 미리 보기 (B3-68 2번, 58.6). 아무것도 바꾸지 않는다.
 * - same: 같은 단위다. 바꿔도 아무 일이 없다 (B3-68 6번).
 * - recipes·keptRecipes: 58.4 레시피 영향 칸. 비면 쓰는 레시피가 없다 (짧은 경고창, 58.6-4).
 * - cleared: 바꾸면 비워지는 지금 값 (★5). null이면 비울 것이 없다. coupangUnitAmount는 저장한 쿠팡 상품의 1개의 양이다
 *   (상품 자체는 남는다).
 * - hasCoupangProduct: 저장한 쿠팡 상품이 있는가 (58.6-3 쿠팡 알림 줄).
 * - leavesFixedStaple: 기본 품목이라 바꾸면 기본 품목에서 빠진다 (B3-68 5번). 상시 재고에는 남는다.
 */
export type UnitChangePreview = {
  ingredient: ManagedIngredientHeader;
  from: IngredientUnit | null;
  to: IngredientUnit | null;
  same: boolean;
  recipes: RecipeImpact[];
  keptRecipes: RecipeImpact[];
  cleared: {
    nutrition: (IngredientNutrition & { basis: NutritionBasis }) | null;
    coupangUnitAmount: number | null;
    packSize: number[] | null;
  };
  hasCoupangProduct: boolean;
  leavesFixedStaple: boolean;
};

/**
 * 단위 바꾸기 결과 (B3-68).
 * - ok: changed가 false면 같은 단위라 아무것도 바꾸지 않았다 (6번). recipeCount는 줄이 바뀐 레시피 수(휴지통 포함),
 *   recalculatedCount·keptCount는 다시 계산한 수와 그대로 둔 수 (58.6-5 완료 문구).
 * - invalid_input: 단위 값이 목록에 없다
 * - not_found: 그런 재료가 없다 (다른 사람의 재료 번호 포함)
 */
export type ChangeIngredientUnitResult =
  | {
      ok: true;
      changed: boolean;
      unit: IngredientUnit | null;
      recipeCount: number;
      recalculatedCount: number;
      keptCount: number;
    }
  | { ok: false; reason: "invalid_input" | "not_found" };

/** 주소·본문의 단위 값: `g`·`ml`·… 그대로, 분량 없음은 `none`(주소)이나 null(본문)이다. 아니면 undefined. */
export function readUnitValue(
  value: unknown,
): IngredientUnit | null | undefined {
  if (value === null || value === "none") return null;
  if (typeof value !== "string") return undefined;
  return INGREDIENT_UNITS.find((unit) => unit === value);
}
