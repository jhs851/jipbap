import Link from "next/link";
import { Suspense } from "react";
import { PRIMARY_BUTTON } from "../_components/button-class";
import { ScreenTitle } from "../_components/screen-title";
import { NEW_RECIPE_HREF } from "./recipe-href";
import { RecipeListScreen } from "./recipe-list-screen";
import { RecipeListSkeleton } from "./recipe-list-skeleton";

/**
 * 레시피 화면 (docs/design.md 4.1, 4.2). 제목 줄(제목과 "+ 추가")은 바로 보이고,
 * 목록은 DB를 요청마다 읽으므로 <Suspense> 안에서 읽는다 (Cache Components).
 */
export default function RecipesPage() {
  return (
    <div className="px-4 pb-6">
      <div className="flex items-center justify-between gap-2">
        <ScreenTitle>레시피</ScreenTitle>
        {/* 주 버튼이지만 높이는 44다 (4.1). 폭은 글자에 맞추고 좌우 여백 16 (1.5) */}
        <Link
          href={NEW_RECIPE_HREF}
          className={`${PRIMARY_BUTTON} h-11! shrink-0 px-4`}
        >
          {/* 보이는 글자는 "+ 추가", 스크린리더 이름은 "레시피 추가" (4.1) */}
          <span>
            <span aria-hidden="true">+ </span>
            <span className="sr-only">레시피 </span>
            추가
          </span>
        </Link>
      </div>
      <Suspense fallback={<RecipeListSkeleton />}>
        <RecipeListScreen />
      </Suspense>
    </div>
  );
}
