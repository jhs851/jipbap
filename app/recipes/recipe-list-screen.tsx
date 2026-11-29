import { connection } from "next/server";
import { getRecipeListView } from "@/data/recipes";
import { RecipeGroup } from "./recipe-group";
import { RecipeListEmpty } from "./recipe-list-empty";

/**
 * 레시피 목록 (docs/design.md 4.1, 4.2). 서버 컴포넌트다.
 * 묶음은 늘 3개(점심, 저녁, 간식)가 오고, 세 묶음이 모두 비었을 때만 빈 화면이다 (docs/api.md 18장).
 * 읽기가 실패하면 예외가 error.tsx(오류 화면)로 간다.
 */
export async function RecipeListScreen() {
  // 목록은 요청마다 DB에서 읽는다. 빌드할 때 미리 읽어 두지 않게 한다 (Cache Components)
  await connection();
  const view = await getRecipeListView();

  if (view.groups.every((group) => group.totalCount === 0)) {
    return <RecipeListEmpty />;
  }

  return (
    <>
      {view.groups.map((group) => (
        <RecipeGroup key={group.slot} group={group} />
      ))}
    </>
  );
}
