/**
 * v2 1-D 재료 영양 (B2-26, decisions.md 158~165행). 재료마다 기준 분량당 kcal·단백질·탄수·지방과 출처를 둔다.
 *
 * - 기준 분량: g 재료는 100 g, 개·모·봉·스쿱·쪽 재료는 1단위 (docs/v2-nutrition.md 결정).
 *   단위가 없는 5개(김치, 다진마늘, 고추장, 올리브유, 소금·후추)는 영양 값을 갖지 않는다 (계산에서 빠짐). DB 검사도 막는다.
 * - 네 값은 다 있거나 다 없다 (일부만 넣으면 거절). 값이 없는 재료는 "값 없음"(null)이고 0과 다르다.
 * - 값은 새 재료를 만들 때만 함께 저장한다. 기존 재료의 값은 앱에서 바꾸지 않는다 (Q58 B). 바로잡기는 po·be의 데이터 반영(B2-28)이다.
 * - 식단 생성·판정·장보기에는 쓰지 않는다. "재료로 계산"(B2-27, domain/recipe-nutrition.ts)에만 쓴다.
 */
import { type IngredientUnit, isMeasuredUnit } from "./ingredient.ts";

/** 기준 분량당 영양. kcal과 g, 소수 둘째 자리까지. */
export type IngredientNutrition = {
  kcal: number;
  proteinG: number;
  carbG: number;
  fatG: number;
};

export const NUTRITION_FIELDS = ["kcal", "proteinG", "carbG", "fatG"] as const;
export type NutritionField = (typeof NUTRITION_FIELDS)[number];

/** 값의 상한 (경계 포함). 기준 분량 하나에 이보다 큰 값은 입력 실수로 본다. DB 칸은 numeric(8,2)다. */
export const NUTRITION_LIMITS = {
  kcal: 10_000,
  grams: 1_000,
  decimals: 2,
} as const;

/** 출처 글의 최대 길이 (글자 수, 앞뒤 공백을 뗀 뒤). docs/v2-nutrition.md 9-4의 문장은 230자 안쪽이다. */
export const NUTRITION_SOURCE_MAX_LENGTH = 500;

/** 기준 분량 (화면이 "100 g당", "100 ml당", "1개당"으로 쓴다). 단위가 없는 재료는 null이다. */
export type NutritionBasis = { amount: number; unit: IngredientUnit };

export function nutritionBasisOf(
  unit: IngredientUnit | null,
): NutritionBasis | null {
  if (unit === null) return null;
  return { amount: isMeasuredUnit(unit) ? 100 : 1, unit };
}
