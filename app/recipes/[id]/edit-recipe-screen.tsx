import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getRecipeEditView } from "@/data/recipes";
import { RecipeForm } from "../_form/recipe-form";
import { RecipeNotFound } from "../_form/recipe-not-found";

interface EditRecipeScreenProps {
  params: PageProps<"/recipes/[id]">["params"];
}

/**
 * 수정 폼의 내용. 서버 컴포넌트다. id가 숫자가 아니면(`/recipes/edit`, `/recipes/abc`, `/recipes/1.5`) 일반 404
 * (app/not-found.tsx), 숫자인데 없는 레시피면 "레시피를 찾을 수 없습니다" (4.5) (2026-11-29 심바 결정, docs/decisions.md).
 * 숫자인 id가 쓸 수 있는 값인지(0, 음수 등)는 be 함수가 판단한다. 읽기가 실패하면 예외가 ../error.tsx(오류 화면)로 간다.
 */
export async function EditRecipeScreen({ params }: EditRecipeScreenProps) {
  const { id } = await params;
  // 숫자가 아닌 id는 proxy.ts가 먼저 404로 돌린다. 여기는 Proxy를 거치지 않은 경우의 안전망이다 (상태는 200으로 남는다)
  if (!Number.isSafeInteger(Number(id))) notFound();
  // 레시피는 요청마다 DB에서 읽는다. 미리 받아 두는 렌더(prefetch)에서 DB를 읽지 않게 한다 (Cache Components)
  await connection();
  const view = await getRecipeEditView(id);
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
