import { connection } from "next/server";
import { getRecipeEditView } from "@/data/recipes";
import { RecipeForm } from "../_form/recipe-form";
import { RecipeNotFound } from "../_form/recipe-not-found";
import { RECIPE_ID_PARAM } from "../recipe-href";

interface EditRecipeScreenProps {
  searchParams: PageProps<"/recipes/edit">["searchParams"];
}

/**
 * 수정 폼의 내용. 서버 컴포넌트다. 없는 레시피(id가 없거나 숫자가 아닌 경우 포함)면 "레시피를 찾을 수 없습니다" (4.5).
 * id의 판단은 be 함수가 한다. 읽기가 실패하면 예외가 ../error.tsx(오류 화면)로 간다.
 */
export async function EditRecipeScreen({
  searchParams,
}: EditRecipeScreenProps) {
  const params = await searchParams;
  // 레시피는 요청마다 DB에서 읽는다. 미리 받아 두는 렌더(prefetch)에서 DB를 읽지 않게 한다 (Cache Components)
  await connection();
  const view = await getRecipeEditView(params[RECIPE_ID_PARAM]);
  if (view === null) return <RecipeNotFound />;
  return (
    <RecipeForm
      // 저장으로 레시피가 바뀌면 폼을 새 값으로 다시 시작한다 (숨은 채 남아 있던 폼의 상태를 버린다)
      key={JSON.stringify(view.recipe)}
      recipe={view.recipe}
      ingredients={view.ingredients}
    />
  );
}
