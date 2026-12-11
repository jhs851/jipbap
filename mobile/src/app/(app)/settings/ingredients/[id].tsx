import { useLocalSearchParams } from "expo-router";
import { IngredientScreen } from "../../../../ingredients/ingredient-screen";

/** 재료 화면 (design-v3 58.3). 주소 값: 재료 id. */
export default function IngredientRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <IngredientScreen key={id} ingredientId={id} />;
}
