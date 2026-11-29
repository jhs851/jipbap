import { Suspense } from "react";
import { RecipeFormSkeleton } from "../_form/recipe-form-skeleton";
import { EditRecipeScreen } from "./edit-recipe-screen";

/**
 * 레시피 수정 폼 (docs/design.md 4.3 ~ 4.5). 주소는 `/recipes/edit?id=12`다.
 * 주소의 id와 DB는 요청마다 다른 값이라 <Suspense> 안에서 읽는다.
 *
 * id를 경로(`/recipes/12`)가 아니라 검색 값에 둔 이유: 경로에 미리 알 수 없는 값이 있으면 루트 레이아웃의 하단 탭이
 * 지금 주소를 빌드 때 알 수 없어 탭 전체를 <Suspense>로 감싸야 한다 (Cache Components). 검색 값은 그렇지 않다.
 */
export default function EditRecipePage({
  searchParams,
}: PageProps<"/recipes/edit">) {
  return (
    <Suspense fallback={<RecipeFormSkeleton title="레시피 수정" />}>
      <EditRecipeScreen searchParams={searchParams} />
    </Suspense>
  );
}
