import { useLocalSearchParams } from "expo-router";
import { RecipeFormScreen } from "../../../../recipes/recipe-form-screen";

/** 레시피 보기의 수정 (design-v3 42.5): 레시피 탭과 같은 수정 폼을 식단 탭 위로. 저장·뒤로 가면 레시피 보기로 돌아간다 */
export default function PlanRecipeEditRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RecipeFormScreen key={id} mode="edit" recipeId={id} />;
}
