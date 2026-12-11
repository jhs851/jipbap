import { useLocalSearchParams } from "expo-router";
import { RecipeFormScreen } from "../../../../recipes/recipe-form-screen";

/**
 * 재료 화면의 쓰는 레시피 칸 → 레시피 수정 폼 (design-v3 58.3-1): 레시피 탭과 같은 폼을 설정 탭 위로.
 * 저장·뒤로 가면 재료 화면으로 돌아간다 (42.5와 같은 방식). 주소 값: 레시피 id
 */
export default function IngredientRecipeEditRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RecipeFormScreen key={id} mode="edit" recipeId={id} />;
}
