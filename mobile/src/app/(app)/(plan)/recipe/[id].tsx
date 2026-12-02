import { useLocalSearchParams } from "expo-router";
import { RecipeViewScreen } from "../../../../recipes/recipe-view-screen";

/** 레시피 보기 (design-v3 42장). 식단 칸 "…" → 레시피 보기로 식단 탭 안에 밀어 들어온다. 주소 값: 레시피 id */
export default function RecipeViewRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RecipeViewScreen key={id} recipeId={id} />;
}
