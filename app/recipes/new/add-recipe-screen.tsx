import { connection } from "next/server";
import { getRecipeFormIngredients } from "@/data/recipes";
import { RecipeForm } from "../_form/recipe-form";

/** 추가 폼의 내용. 서버 컴포넌트다. 읽기가 실패하면 예외가 ../error.tsx(오류 화면)로 간다 */
export async function AddRecipeScreen() {
  // 재료는 요청마다 DB에서 읽는다. 빌드할 때 미리 읽어 두지 않게 한다 (Cache Components)
  await connection();
  const ingredients = await getRecipeFormIngredients();
  return <RecipeForm ingredients={ingredients} />;
}
