import { useLocalSearchParams } from "expo-router";
import { RecipeFormScreen } from "../../../recipes/recipe-form-screen";

/** 레시피 수정 폼 (docs/design-v2.md 4.3). 주소 값: 레시피 id. */
export default function EditRecipeRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RecipeFormScreen key={id} mode="edit" recipeId={id} />;
}
