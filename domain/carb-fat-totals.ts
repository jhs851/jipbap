/**
 * v2 A4 하루 탄수화물·지방 합계 (B2-11 2~4번, v2 Q10·Q41). 순수 함수다.
 *
 * - 레시피 칸만 더한다. 치팅·외식·스킵 칸은 더하지 않는다 (4번).
 * - 더할 레시피 중 하나라도 값이 없으면(null) 그 영양소의 합계는 "값 없음"(null)이다. 아는 값만 더한 숫자를 내지 않는다 (Q41).
 *   탄수와 지방은 따로 판단한다 (탄수만 비면 탄수 합계만 null).
 * - 더한 레시피 중 하나라도 추정치면 합계도 추정이다 (estimated). 앱은 "추정" 표시를 붙인다.
 * - 보여 주기만 한다. 하루 판정(규칙 5)과 식단 생성에는 쓰지 않는다 (Q10).
 */

/** 레시피 하나의 탄수·지방 (g). null은 값 없음. */
export type RecipeCarbFat = {
  carbG: number | null;
  fatG: number | null;
  /** 값이 추정치인가 (시드 19개는 PO2-01 추정치). */
  estimated: boolean;
};

/** 하루 합계. 모양은 RecipeCarbFat과 같다. */
export type CarbFatTotals = RecipeCarbFat;

function sumOrNull(values: readonly (number | null)[]): number | null {
  if (values.some((value) => value === null)) return null;
  return values.reduce<number>((total, value) => total + (value ?? 0), 0);
}

/** 하루에 든 레시피 칸들의 탄수·지방 합계. 레시피가 아닌 칸은 넘기지 않는다. */
export function sumCarbFat(recipes: readonly RecipeCarbFat[]): CarbFatTotals {
  return {
    carbG: sumOrNull(recipes.map((recipe) => recipe.carbG)),
    fatG: sumOrNull(recipes.map((recipe) => recipe.fatG)),
    estimated: recipes.some((recipe) => recipe.estimated),
  };
}
