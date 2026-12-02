import type { RecipeDetail } from "../../../domain/recipe-pool-view.ts";
import { formatNumber } from "../plan/plan-format";
import { FormGroup } from "../ui/form-group";
import { ValueRow } from "../ui/value-row";

/**
 * 레시피 보기의 영양 (design-v3 42.2 4번): 칼로리·단백질·탄수화물·지방, 보기 전용. 두 끼 레시피면 머리말 "영양 (한 끼 몫)"이고
 * 값은 서버의 한 끼 몫(perMeal) 그대로. 탄수·지방이 추정이면 값 앞에 "추정", 비었으면 "값 없음".
 */
export function RecipeViewNutrition({ recipe }: { recipe: RecipeDetail }) {
  const twoMeals = recipe.twoMeals === true;
  const values = recipe.perMeal ?? recipe;
  const grams = (value: number | null) =>
    value === null ? "값 없음" : `${formatNumber(value)} g`;
  const estimated = (value: number | null) =>
    recipe.carbFatEstimated && value !== null ? "추정" : undefined;
  return (
    <FormGroup header={twoMeals ? "영양 (한 끼 몫)" : "영양"}>
      <ValueRow label="칼로리" value={`${formatNumber(values.kcal)} kcal`} />
      <ValueRow label="단백질" value={`${formatNumber(values.proteinG)} g`} />
      <ValueRow
        label="탄수화물"
        value={grams(values.carbG)}
        valuePill={estimated(values.carbG)}
      />
      <ValueRow
        label="지방"
        value={grams(values.fatG)}
        valuePill={estimated(values.fatG)}
      />
    </FormGroup>
  );
}
