import { Suspense } from "react";
import { RecipeFormSkeleton } from "../_form/recipe-form-skeleton";
import { EditRecipeScreen } from "./edit-recipe-screen";

/**
 * 레시피 수정 폼 (docs/design.md 4.3 ~ 4.5). 주소는 `/recipes/12`다 (2026-11-29 심바 결정, docs/decisions.md).
 * 주소의 id와 DB는 요청마다 다른 값이라 <Suspense> 안에서 읽는다. `/recipes/new`는 따로 있는 정적 경로가 먼저 잡는다.
 *
 * 경로의 id는 빌드 때 알 수 없어서, 루트 레이아웃의 하단 탭은 지금 주소를 읽는 부분을 <Suspense>로 감싼다
 * (app/_components/bottom-tabs.tsx).
 */
export default function EditRecipePage({ params }: PageProps<"/recipes/[id]">) {
  return (
    <Suspense fallback={<RecipeFormSkeleton title="레시피 수정" />}>
      <EditRecipeScreen params={params} />
    </Suspense>
  );
}
