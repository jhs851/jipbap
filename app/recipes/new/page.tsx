import { Suspense } from "react";
import { RecipeFormSkeleton } from "../_form/recipe-form-skeleton";
import { AddRecipeScreen } from "./add-recipe-screen";

/** 레시피 추가 폼 (docs/design.md 4.3). 재료 선택 칸의 재료는 요청마다 DB에서 읽으므로 <Suspense> 안에서 읽는다 */
export default function NewRecipePage() {
  return (
    <Suspense fallback={<RecipeFormSkeleton title="레시피 추가" />}>
      <AddRecipeScreen />
    </Suspense>
  );
}
