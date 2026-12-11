/**
 * 재료 관리 화면의 표시용 글자 (design-v3 58장). 숫자는 서버 값 그대로 쓰고 앱이 다시 계산하지 않는다 (58.4).
 */
import type {
  IngredientCategory,
  IngredientUnit,
} from "../../../domain/ingredient.ts";
import type {
  IngredientManageItem,
  RecipeLineState,
} from "../../../domain/ingredient-manage.ts";
import type {
  IngredientNutrition,
  NutritionBasis,
} from "../../../domain/ingredient-nutrition.ts";
import { formatNumber } from "../plan/plan-format";
import { formatBasis, formatNutritionNumber } from "../recipes/recipe-format";
import { CATEGORY_LABELS, formatAmount } from "../shopping/shopping-format";

export const NO_AMOUNT_LABEL = "분량 없음";
export const BLANK_LABEL = "분량 빔";

/** 단위 메뉴의 항목 순서 (58.6-1, 41.1). null은 분량 없음 */
export const UNIT_CHOICES: readonly (IngredientUnit | null)[] = [
  "g",
  "ml",
  "개",
  "모",
  "봉",
  "스쿱",
  "쪽",
  null,
];

/** 단위 글자: `g` … 또는 `분량 없음` */
export function unitLabel(unit: IngredientUnit | null): string {
  return unit ?? NO_AMOUNT_LABEL;
}

/** 단위 뒤 "로/으로"는 단위마다 고정한다 (58.6-2: 읽는 소리로 고름) */
const UNIT_WITH_RO: Record<IngredientUnit, string> = {
  g: "g로",
  ml: "ml로",
  개: "개로",
  모: "모로",
  봉: "봉으로",
  스쿱: "스쿱으로",
  쪽: "쪽으로",
};

export function unitWithRo(unit: IngredientUnit): string {
  return UNIT_WITH_RO[unit];
}

/** 레시피 줄의 분량 값: `15 g` / `분량 없음` / `분량 빔` */
export function lineValueOf(state: RecipeLineState): string {
  switch (state.kind) {
    case "amount":
      return formatAmount(state.amount, state.unit);
    case "no_amount":
      return NO_AMOUNT_LABEL;
    case "blank":
      return BLANK_LABEL;
  }
}

/** 재료 화면 쓰는 레시피 칸 둘째 줄 (58.3-1): `간장 15 g` / `김치 분량 없음` / `간장 분량 빔 · 바꾸기 전 15 g` */
export function recipeUseLineOf(name: string, state: RecipeLineState): string {
  if (state.kind === "blank" && state.previous !== null) {
    return `${name} ${BLANK_LABEL} · 바꾸기 전 ${formatAmount(state.previous.amount, state.previous.unit)}`;
  }
  return `${name} ${lineValueOf(state)}`;
}

/** 재료 관리 칸 둘째 줄의 덩어리 (58.2): 단위, 레시피 수, 분량 빈 레시피 수, 기본 품목·상시 재고 */
export function manageRowParts(item: IngredientManageItem): string[] {
  return [
    item.unit === null ? NO_AMOUNT_LABEL : `단위 ${item.unit}`,
    item.recipeCount === 0
      ? "쓰는 레시피 없음"
      : `레시피 ${formatNumber(item.recipeCount)}개`,
    ...(item.blankRecipeCount > 0
      ? [`분량 빈 레시피 ${formatNumber(item.blankRecipeCount)}개`]
      : []),
    ...(item.isFixedStaple
      ? ["기본 품목"]
      : item.isStaple
        ? ["상시 재고"]
        : []),
  ];
}

/** 재료 화면 머리 둘째 줄 (58.3 2번): `채소·양념 · 기본 품목` */
export function headLineOf(item: {
  category: IngredientCategory;
  isStaple: boolean;
  isFixedStaple: boolean;
}): string {
  const tail = item.isFixedStaple
    ? " · 기본 품목"
    : item.isStaple
      ? " · 상시 재고"
      : "";
  return `${CATEGORY_LABELS[item.category]}${tail}`;
}

/** 영양 값: `100 g당 53 kcal · 단백질 7.9 g` (58.3-3, 기준 분량은 v2 15.5) */
export function nutritionText(
  nutrition: IngredientNutrition & { basis: NutritionBasis },
): string {
  const n = formatNutritionNumber;
  return `${formatBasis(nutrition.basis.unit)}당 ${n(nutrition.kcal)} kcal · 단백질 ${n(nutrition.proteinG)} g`;
}

/** 쿠팡 상품 칸 (58.3-3): `저장함 · 1개 500 g` / `저장함 · 1개의 양 없음` / 분량 없는 재료 `저장함` / `없음` */
export function coupangText(
  product: { unitAmount: number | null } | null,
  unit: IngredientUnit | null,
): string {
  if (product === null) return "없음";
  if (unit === null) return "저장함";
  return product.unitAmount === null
    ? "저장함 · 1개의 양 없음"
    : `저장함 · 1개 ${formatAmount(product.unitAmount, unit)}`;
}

/** 묶음 크기 (58.3-3): `10개·15개` (단위를 붙여 `·`로 잇는다) */
export function packSizeText(
  packSize: readonly number[],
  unit: IngredientUnit | null,
): string {
  return packSize
    .map((count) =>
      unit === null ? formatNumber(count) : formatAmount(count, unit),
    )
    .join("·");
}
