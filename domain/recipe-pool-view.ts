/**
 * 레시피 화면(목록, 추가·수정 폼)에 주는 값의 타입과 그 값을 만드는 순수 함수 (B-18).
 * data/recipes.ts가 DB에서 읽은 값을 이 함수로 화면용으로 고른다 (R1). 클라이언트 컴포넌트도 타입을 가져다 쓸 수 있다.
 */

import type { IngredientCategory, IngredientUnit } from "./ingredient.ts";
import {
  type IngredientNutrition,
  type NutritionBasis,
  nutritionBasisOf,
} from "./ingredient-nutrition.ts";
import type { MealTargetRanges } from "./meal-target-range.ts";
import { type MainProtein, SLOTS, type Slot } from "./recipe.ts";

/** 목록의 레시피 한 줄 (docs/design.md 4.1). */
export type RecipeListItem = {
  id: number;
  name: string;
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
};

/** 슬롯 묶음 하나. 묶음 제목 줄의 `활성 7 / 전체 8`이 activeCount, totalCount다. */
export type RecipeSlotGroup = {
  slot: Slot;
  activeCount: number;
  totalCount: number;
  /** 만든 순서. 활성 여부로 자리가 바뀌지 않는다. 비어 있을 수 있다 (4.2의 "이 끼니의 레시피가 없습니다"). */
  recipes: readonly RecipeListItem[];
};

export type RecipeListView = {
  /** 항상 3개: 점심, 저녁, 간식 순서. */
  groups: readonly RecipeSlotGroup[];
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
   * 분량을 정하지 않는 상시 재고 품목인지. true면 분량 입력 칸 대신 `분량 없음 · 상시 재고`를 보인다.
   * N5의 고정 5개(김치, 다진마늘, 고추장, 올리브유, 소금·후추)만 true다. 양파를 상시 재고로 추가해도 false다.
   */
  noAmount: boolean;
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
  /** 분량을 정하지 않는 재료면 null. */
  amount: number | null;
};

/** 수정 폼에 채울 레시피. */
export type RecipeDetail = RecipeListItem & {
  /** 재료의 id순이다 (재료 시드의 순서: 단백질, 탄수화물, 채소·양념. 새 재료는 뒤). */
  lines: readonly RecipeDetailLine[];
  /** 만드는 법 (B-5, 조리 순서·메모). 없으면 null. 목록(RecipeListItem)에는 없다. 서버는 늘 보낸다. 앱의 기존 시험 자료가 깨지지 않게 타입만 선택 항목이다. */
  steps?: string | null;
};

/** 수정 폼 화면이 한 번에 받는 값. */
export type RecipeEditView = {
  recipe: RecipeDetail;
  /** 선택 칸의 재료 전부. 이름 가나다순. */
  ingredients: readonly RecipeFormIngredient[];
};

/** 레시피를 슬롯 묶음 3개로 나눈다. recipes는 만든 순서로 넘긴다. */
export function buildRecipeListView(
  recipes: readonly RecipeListItem[],
): RecipeListView {
  return {
    groups: SLOTS.map((slot) => {
      const inSlot = recipes.filter((recipe) => recipe.slot === slot);
      return {
        slot,
        activeCount: inSlot.filter((recipe) => recipe.isActive).length,
        totalCount: inSlot.length,
        recipes: inSlot,
      };
    }),
  };
}

/** DB의 재료를 폼의 선택 칸 순서(이름 가나다순)로 고른다. 단위가 없는 재료가 "분량을 정하지 않는 품목"이다. */
export function buildRecipeFormIngredients(
  rows: readonly {
    id: number;
    name: string;
    category: IngredientCategory;
    unit: IngredientUnit | null;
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
