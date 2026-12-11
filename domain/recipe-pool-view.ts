/**
 * 레시피 화면(목록, 추가·수정 폼)에 주는 값의 타입과 그 값을 만드는 순수 함수 (B-18).
 * data/recipes.ts가 DB에서 읽은 값을 이 함수로 화면용으로 고른다 (R1). 클라이언트 컴포넌트도 타입을 가져다 쓸 수 있다.
 */

import type { IngredientCategory, IngredientUnit } from "./ingredient.ts";
import type { PreviousAmount } from "./ingredient-manage.ts";
import {
  type IngredientNutrition,
  type NutritionBasis,
  nutritionBasisOf,
} from "./ingredient-nutrition.ts";
import type { MealTargetRanges } from "./meal-target-range.ts";
import {
  type MainProtein,
  perMealValue,
  type RecipeMeal,
  SLOTS,
  type Slot,
  servesSlot,
  slotsOfMeal,
} from "./recipe.ts";

/** 목록의 레시피 한 줄 (docs/design.md 4.1). */
export type RecipeListItem = {
  id: number;
  name: string;
  /**
   * 쓰일 끼니 (v3 B3-23). 점심만 ["lunch"], 저녁만 ["dinner"], 점심·저녁 ["lunch", "dinner"], 간식 ["snack"]. 화면은 이 값을 읽는다.
   * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  meals?: readonly Slot[];
  /**
   * 옛 끼니 하나 (v1·v2 앱 빌드가 읽는 값, docs/api-v3.md "끼니 여러 개"). 끼니가 하나면 그 끼니다.
   * 점심·저녁 둘 다면: 옛 묶음(groups) 안에서는 그 묶음의 끼니, 그 밖(새 묶음 sections, 한 개 읽기)에서는 "lunch"다.
   */
  slot: Slot;
  /** 간식이면 null. */
  mainProtein: MainProtein | null;
  kcal: number;
  proteinG: number;
  /** 탄수화물·지방 g (v2 A4, B2-10). 모르면 null("값 없음")이다. 웹 화면은 읽지 않는다. */
  carbG: number | null;
  fatG: number | null;
  /**
   * 탄수·지방이 추정치인가 (B2-11). 시드 19개는 PO2-01 추정치라 true다. 앱은 true면 "추정" 표시를 붙인다.
   * 앱에서 탄수·지방을 바꿔 저장하면 false가 된다.
   */
  carbFatEstimated: boolean;
  isActive: boolean;
  /**
   * 두 끼 레시피 (v3 B3-25). 켜져 있으면 위 kcal·proteinG·carbG·fatG는 폼에 넣은 두 끼 몫이고, 화면에 보일 한 끼 몫은 perMeal이다.
   * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  twoMeals?: boolean;
  /**
   * 한 끼 몫 영양 (B3-25 2번): 두 끼 레시피면 반(domain/recipe.ts perMealValue, .5는 올림), 아니면 위 값 그대로.
   * 목록·레시피 보기·식단 칸은 이 값을 보인다. 서버는 늘 보낸다. 타입만 선택 항목이다.
   */
  perMeal?: {
    kcal: number;
    proteinG: number;
    carbG: number | null;
    fatG: number | null;
  };
  /**
   * 분량 빈 줄이 있는 레시피인가 (v3 묶음 바 B3-72 8번, 화면 명세(v3) 58.7-1 **분량 빔** 알약). 재료 단위를 바꾸면 생긴다.
   * 있을 때만 true로 온다. 없으면 칸이 없다 (옛 빌드·기존 시험 자료와 같은 모양).
   */
  hasBlankAmount?: boolean;
};

/** 슬롯 묶음 하나. 묶음 제목 줄의 `활성 7 / 전체 8`이 activeCount, totalCount다. */
export type RecipeSlotGroup = {
  slot: Slot;
  activeCount: number;
  totalCount: number;
  /** 만든 순서. 활성 여부로 자리가 바뀌지 않는다. 비어 있을 수 있다 (4.2의 "이 끼니의 레시피가 없습니다"). */
  recipes: readonly RecipeListItem[];
};

/**
 * 레시피 목록의 새 묶음 (v3 B3-23, design-v3 37.3). main은 점심·저녁 묶음(점심만·저녁만·점심·저녁 레시피 모두), snack은 간식 묶음.
 */
export const RECIPE_SECTIONS = ["main", "snack"] as const;
export type RecipeSectionKey = (typeof RECIPE_SECTIONS)[number];

/** 새 묶음 하나. 레시피는 이름 가나다순이고, 이름이 같으면 점심만 → 저녁만 → 점심·저녁 순이다 (design-v3 37.3). */
export type RecipeSection = {
  section: RecipeSectionKey;
  activeCount: number;
  totalCount: number;
  recipes: readonly RecipeListItem[];
};

export type RecipeListView = {
  /**
   * 옛 묶음 (v1·v2 앱 빌드). 항상 3개: 점심, 저녁, 간식 순서이고 묶음 안은 만든 순서다.
   * 점심·저녁 둘 다인 레시피는 점심 묶음과 저녁 묶음에 모두 든다 (그 묶음에서의 slot은 묶음의 끼니).
   */
  groups: readonly RecipeSlotGroup[];
  /**
   * 새 묶음 (v3 B3-23): 점심·저녁, 간식 순서로 항상 2개. 같은 레시피는 한 번만 든다. 새 앱은 이것을 그린다.
   * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  sections?: readonly RecipeSection[];
  /**
   * 끼니별 목표 범위 (B-3, B2-40, SPEC 2장 고정값). 레시피 폼이 칸에서 나올 때 경고에 쓴다.
   * 앱용 API(GET /api/recipes)는 늘 보낸다. 웹 화면은 읽지 않고, 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  targetRanges?: MealTargetRanges;
};

/** 레시피 폼의 재료 선택 칸에 넣을 재료 하나 (docs/design.md 4.3, B-18 11번). */
export type RecipeFormIngredient = {
  id: number;
  name: string;
  category: IngredientCategory;
  /** 분량의 단위. noAmount가 true면 null이다. */
  unit: IngredientUnit | null;
  /**
   * 분량을 정하지 않는(단위 없는) 재료인지. true면 분량 입력 칸이 없다.
   * 기본 품목 5개(김치, 다진마늘, 고추장, 올리브유, 소금·후추)와 사용자가 만든 분량 없는 재료(v3 B3-29)가 true다.
   * 양파를 상시 재고로 추가해도 false다. 상시 재고인지는 이 값이 아니라 isStaple로 가른다.
   */
  noAmount: boolean;
  /**
   * 지금 상시 재고인가 (v3 B3-29 뒤, 그 사람의 `GET /api/staples` staples[]에 있는 재료면 true). 기본 품목 5개는 늘 true다.
   * 사용자가 만든 분량 없는 재료를 상시 재고에서 빼면 noAmount: true, isStaple: false다. 앱은 그 줄을 `분량 없음`만으로 보인다.
   * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다 (옛 빌드는 읽지 않는다, docs/api-v3.md 6.4).
   */
  isStaple?: boolean;
  /** 지금 쿠팡 검색어 (`쿠팡 검색어: 돼지 목살 구이용`). */
  coupangQuery: string;
  /**
   * 기준 분량당 영양 (v2 1-D, B2-26). 값이 없으면 null("값 없음", 0이 아니다). 웹 화면은 읽지 않는다.
   * basis는 기준 분량이다: g 재료는 { amount: 100, unit: "g" }, 그 밖은 { amount: 1, unit }. 단위가 없는 5개는 늘 null이다.
   */
  nutrition: (IngredientNutrition & { basis: NutritionBasis }) | null;
  /** 영양 값의 출처 글. 없으면 null. */
  nutritionSource: string | null;
};

/** 수정 폼에 채울 레시피의 재료 줄 하나. */
export type RecipeDetailLine = {
  ingredientId: number;
  /** 분량을 정하지 않는 재료면 null. 분량 빈 줄(amountBlank)도 null이다. */
  amount: number | null;
  /**
   * 분량 빈 줄인가 (v3 묶음 바 B3-72 8번): 단위가 있는 재료인데 분량이 비어 있다. 재료 단위를 바꾸면 생긴다(★14: 채워야 저장된다).
   * 분량 빈 줄에만 true로 온다. 다른 줄에는 칸이 없다.
   */
  amountBlank?: boolean;
  /** 단위를 바꾸기 전 분량과 단위 (★15, 폼의 `단위를 바꾸기 전 분량: 15 g`). 분량 빈 줄이고 남긴 값이 있을 때만 온다. */
  previousAmount?: PreviousAmount;
};

/** 수정 폼에 채울 레시피. */
export type RecipeDetail = RecipeListItem & {
  /** 재료의 id순이다 (재료 시드의 순서: 단백질, 탄수화물, 채소·양념. 새 재료는 뒤). */
  lines: readonly RecipeDetailLine[];
  /** 만드는 법 (B-5, 조리 순서·메모). 없으면 null. 목록(RecipeListItem)에는 없다. 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다. */
  steps?: string | null;
  /**
   * 휴지통에 넣은 시각 (v3 B3-21, ISO 8601 UTC). 휴지통에 없으면 null. 레시피 보기 화면(F3-23)의 "휴지통" 표시에 쓴다.
   * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  hiddenAt?: string | null;
  /**
   * 이 레시피의 남은 끼니가 들어 있는 식단 칸 수 (v3 B3-26, design-v3 38.1: 두 끼 분량을 끌 때 경고창). 모든 주를 센다.
   * 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다.
   */
  leftoverCellCount?: number;
};

/** 수정 폼 화면이 한 번에 받는 값. */
export type RecipeEditView = {
  recipe: RecipeDetail;
  /** 선택 칸의 재료 전부. 이름 가나다순. */
  ingredients: readonly RecipeFormIngredient[];
};

/** DB에서 읽은 레시피 한 줄. 끼니는 쓰일 끼니(meal) 하나로 온다. */
export type RecipeRow = Omit<RecipeListItem, "meals" | "slot" | "perMeal"> & {
  meal: RecipeMeal;
};

/** 줄을 목록의 한 줄로 바꾼다. legacySlot은 옛 slot 값이고, 생략하면 쓰일 끼니의 첫 끼니다 (둘 다면 점심). */
export function toRecipeListItem<Row extends RecipeRow>(
  row: Row,
  legacySlot?: Slot,
): Omit<Row, "meal"> & {
  meals: Slot[];
  slot: Slot;
  twoMeals: boolean;
  perMeal: NonNullable<RecipeListItem["perMeal"]>;
} {
  const { meal, ...rest } = row;
  const meals = slotsOfMeal(meal);
  const twoMeals = row.twoMeals ?? false;
  return {
    ...rest,
    meals,
    slot: legacySlot ?? meals[0],
    twoMeals,
    perMeal: {
      kcal: perMealValue(row.kcal, twoMeals),
      proteinG: perMealValue(row.proteinG, twoMeals),
      carbG: perMealValue(row.carbG, twoMeals),
      fatG: perMealValue(row.fatG, twoMeals),
    },
  };
}

/** 이름이 같을 때의 순서: 점심만 → 저녁만 → 점심·저녁 (design-v3 37.3). 간식 묶음에는 간식뿐이다. */
const SAME_NAME_ORDER: Record<RecipeMeal, number> = {
  lunch: 0,
  dinner: 1,
  lunch_dinner: 2,
  snack: 3,
};

/**
 * 목록 한 줄의 쓰일 끼니. DB 줄은 meal을 가진다. 이미 목록 모양인 줄(앱의 시험용 가짜 서버가 넘긴다)은 meals,
 * 그것도 없으면 옛 slot 하나로 본다.
 */
function mealOfRow(row: RecipeRow | RecipeListItem): RecipeMeal {
  if ("meal" in row) return row.meal;
  const meals = row.meals ?? [row.slot];
  if (meals.includes("snack")) return "snack";
  if (meals.includes("lunch") && meals.includes("dinner")) {
    return "lunch_dinner";
  }
  return meals.includes("dinner") ? "dinner" : "lunch";
}

/**
 * 레시피를 옛 묶음 3개(groups)와 새 묶음 2개(sections)로 나눈다. rows는 만든 순서로 넘긴다.
 * 가나다는 Intl의 한국어 정렬(localeCompare "ko")이다. 이름·끼니가 모두 같으면 만든 순서다.
 */
export function buildRecipeListView(
  input: readonly (RecipeRow | RecipeListItem)[],
): RecipeListView {
  const rows: RecipeRow[] = input.map((row) => {
    const {
      slot: _slot,
      meals: _meals,
      perMeal: _perMeal,
      ...rest
    } = row as RecipeListItem;
    return { ...(rest as Omit<RecipeRow, "meal">), meal: mealOfRow(row) };
  });
  const sorted = [...rows].sort(
    (a, b) =>
      a.name.localeCompare(b.name, "ko") ||
      SAME_NAME_ORDER[a.meal] - SAME_NAME_ORDER[b.meal],
  );
  const sectionOf = (row: RecipeRow): RecipeSectionKey =>
    row.meal === "snack" ? "snack" : "main";
  return {
    groups: SLOTS.map((slot) => {
      const inSlot = rows
        .filter((row) => servesSlot(row.meal, slot))
        .map((row) => toRecipeListItem(row, slot));
      return {
        slot,
        activeCount: inSlot.filter((recipe) => recipe.isActive).length,
        totalCount: inSlot.length,
        recipes: inSlot,
      };
    }),
    sections: RECIPE_SECTIONS.map((section) => {
      const inSection = sorted
        .filter((row) => sectionOf(row) === section)
        .map((row) => toRecipeListItem(row));
      return {
        section,
        activeCount: inSection.filter((recipe) => recipe.isActive).length,
        totalCount: inSection.length,
        recipes: inSection,
      };
    }),
  };
}

/** DB의 재료를 폼의 선택 칸 순서(이름 가나다순)로 고른다. 단위가 없는 재료가 "분량을 정하지 않는 품목"이고, isStaple은 지금 상시 재고인지다. */
export function buildRecipeFormIngredients(
  rows: readonly {
    id: number;
    name: string;
    category: IngredientCategory;
    unit: IngredientUnit | null;
    isStaple: boolean;
    coupangQuery: string;
    nutrition: IngredientNutrition | null;
    nutritionSource: string | null;
  }[],
): RecipeFormIngredient[] {
  return rows
    .map((row) => {
      const basis = nutritionBasisOf(row.unit);
      return {
        id: row.id,
        name: row.name,
        category: row.category,
        unit: row.unit,
        noAmount: row.unit === null,
        isStaple: row.isStaple,
        coupangQuery: row.coupangQuery,
        nutrition:
          basis === null || row.nutrition === null
            ? null
            : { ...row.nutrition, basis },
        nutritionSource: row.nutritionSource,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));
}
